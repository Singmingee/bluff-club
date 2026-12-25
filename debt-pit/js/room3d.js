// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v2.1 — 1인칭 3D 독방 씬 (단일 WebGLRenderer · 1-WebGL-컨텍스트)
// 19종 전용 실사 .glb (모두 CC BY 4.0 · WebP 경량화) 을 하나의 WebGL 씬에 배치.
//   the_room · jennings_slot · dystopian_atm · vintage_telephone · hatch · solitary_door
//   wooden_drawer · skull_salazar · roman_coins · sapphire_dice · horseshoe · skeleton_key
//   fine_gold_bar · diamond · reception_bell · skull_lantern · cthulhu_artifact
//   old_lock_and_key · gold_coin
// v2.1 변경: 슬롯 릴 창 매립(틸트 정렬 + 다크 메탈 베젤) · 해치 사각 암흑 샤프트 ·
//   서랍 위 소품 Box3().max.y 정확 접지 · 철문 뒤 복도 암흑 백박스 · 벽면 실시간 포스터 2종 ·
//   슬롯 옆 물리 붉은 버튼 · 어두운 호러 조명 + FogExp2 · 스크린 UV 레이캐스트
// ─────────────────────────────────────────────────────────────────────────────
import * as T from '../assets/vendor/three.module.js';
import { GLTFLoader } from '../assets/vendor/GLTFLoader.js';

const BASE = './assets/3d/';

// 도감(3D SHOWCASE) 목록 — 20종 전원 (v2.1: clover_pit_arcade.glb 메인 장착 + jennings_slot.glb 도감 보존)
export const GALLERY = [
  { id: 'room',      ko: '벽돌 독방',          en: 'The Room',              by: 'brewed-e',              role: '메인 3D 배경',        note: '스포트라이트가 떨어지는 어두운 벽돌 밀실' },
  { id: 'arcade',    ko: '아케이드 슬롯 캐비닛', en: 'Clover Pit Arcade',     by: 'zosfas',                role: '정면 슬롯 · 라이브 릴', note: '상단 LED 전광판 + 오목한 CRT 창 + 5×3 릴이 내장된 강철 아케이드 캐비닛' },
  { id: 'slot',      ko: 'Jennings 슬롯머신',   en: 'Jennings Four Star Chief', by: 'Klinepeter',        role: '도감 보존 · 빈티지 슬롯', note: '5×3 릴 스크린과 3D 레버가 달린 빈티지 슬롯' }, 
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
  room: 'the_room.glb', arcade: 'clover_pit_arcade.glb', slot: 'jennings_slot.glb', atm: 'dystopian_atm.glb', phone: 'vintage_telephone.glb',
  hatch: 'hatch.glb', door: 'solitary_door.glb', drawer: 'wooden_drawer.glb', skull: 'skull_salazar.glb',
  coins: 'roman_coins.glb', dice: 'sapphire_dice.glb', horseshoe: 'horseshoe.glb', skey: 'skeleton_key.glb',
  goldbar: 'fine_gold_bar.glb', diamond: 'diamond.glb', bell: 'reception_bell.glb', lantern: 'skull_lantern.glb',
  cthulhu: 'cthulhu_artifact.glb', lockkey: 'old_lock_and_key.glb', goldcoin: 'gold_coin.glb',
};
// 로딩 우선순위 — 배경방 + 아케이드 슬롯 + 전화 + ATM 먼저, 소품·해치·문·도감 전용(jennings)은 순차
const LOAD_ORDER = ['room', 'arcade', 'lantern', 'phone', 'atm', 'drawer', 'hatch', 'door', 'coins', 'cthulhu', 'bell',
  'horseshoe', 'dice', 'skey', 'goldbar', 'diamond', 'lockkey', 'skull', 'goldcoin', 'slot'];

const PRESETS = {
  overview: { p: [0.02, 1.62, 2.56], t: [0.06, 1.20, -1.30], fov: 58 },
  slot:     { p: [-0.03, 1.44, 0.42], t: [-0.04, 1.17, -1.04], fov: 44 },
  atm:      { p: [-0.25, 1.36, 0.34], t: [-1.60, 1.30, -1.34], fov: 46 },
  phone:    { p: [0.55, 1.55, 0.20], t: [1.70, 1.02, -1.42], fov: 40 },
  drawer:   { p: [0.55, 1.52, 0.28], t: [1.72, 0.92, -1.36], fov: 44 },
  hatch:    { p: [0.0, 1.70, 2.46], t: [0.0, 0.20, 0.55], fov: 56 },
  door:     { p: [-0.80, 1.55, 0.45], t: [0.0, 1.42, -2.86], fov: 56 },
  curse:    { p: [0.16, 1.50, 1.36], t: [-0.36, 1.34, -0.36], fov: 52 },
  ending:   { p: [-0.92, 1.52, 0.42], t: [-0.16, 1.42, -2.86], fov: 52 },
};

// ── 메인 슬롯 = clover_pit_arcade.glb (실측 world 좌표: 모델 중심 0, 크기 1.737×2.0×1.548)
//    원본 지오메트리·UV 100% 보존 모델 · scale 1.0 그대로 사용
const SLOT_SCALE = 0.80;
const SLOT_POS = [0.10, 0.0, -1.30];
const ARC = {
  // 중앙 오목 CRT 창 (back plane z=0.322) → 5×3 릴 매립
  CRT: { cx: -0.1725, cy: 0.2135, z: 0.322, w: 0.859, h: 0.653 },
  // 상단 검정 LED 전광판 (z=0.207)
  LED: { cx: -0.164, cy: 0.8295, z: 0.207, w: 0.858, h: 0.217 },
  // 전면 받침대 물리 버튼 (내장 흰 버튼 위에 붉은 돔 캡)
  BTN: { x: 0.36, y: -0.262, z: 0.60 },
  LED_CANVAS: [512, 128],
};

const cam = { p: new T.Vector3(0.05, 1.62, 2.46), t: new T.Vector3(0.05, 1.22, -1.45), fov: 56 };

// 세로 화면(폰 390×844)에서도 슬롯 CRT 화면이 좌우로 잘리지 않도록 수평 화각 보정
function portraitFov(baseFov, asp) {
  const t = Math.tan(baseFov * Math.PI / 360) * (0.62 + 0.38 * (1.333 / Math.max(0.3, asp)));
  return Math.atan(t) * 360 / Math.PI;
}

export async function createRoom(canvas, hooks = {}) {
  const { onPick = () => {}, onLoaded = () => {}, onProgress = () => {} } = hooks;

  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  let ctxLost = 0;
  let ctxLostNow = false;
  // CanvasTexture 재생성 (컨텍스트 손실 복구 후에도 LED · 슬롯 스크린 · 포스터 · ATM CRT 가 그대로 보이도록)
  function refreshCanvasTextures() {
    const mk = (old, canvas, mesh) => {
      if (!canvas || !mesh) return old;
      try {
        const t = new T.CanvasTexture(canvas);
        t.colorSpace = T.SRGBColorSpace;
        t.generateMipmaps = false; t.minFilter = T.NearestFilter; t.magFilter = T.NearestFilter;
        if (mesh.material) { mesh.material.map = t; mesh.material.needsUpdate = true; }
        if (old && old.dispose) { try { old.dispose(); } catch (_) {} }
        return t;
      } catch (_) { return old; }
    };
    // 먼저 캔버스를 다시 그리고(컨텍스트 손실 중 비워졌을 수 있음) 텍스처를 새로 만든다
    try { if (ledCtx && ledCanvas) drawLed(ledValue, ledTone); } catch (_) {}
    try {
      if (posterLC && posterR && posterR.userData.retro) {
        const lr = posterL.userData.retro, rr = posterR.userData.retro;
        posterLC.setTransform(lr.sx, 0, 0, lr.sy, 0, 0); paintSymbolPoster(posterLC, 512, 650, posterData || { symbols: [], deadline: 1, cursePct: 0 }); posterLC.setTransform(1, 0, 0, 1, 0, 0);
        posterRC.setTransform(rr.sx, 0, 0, rr.sy, 0, 0); paintPatternPoster(posterRC, 640, 810, posterData || { patterns: [] }); posterRC.setTransform(1, 0, 0, 1, 0, 0);
      }
    } catch (_) {}
    for (const o of [docScreen, atmSign, bonusBox, ticketBox]) { try { if (o && o.refresh) o.refresh(); } catch (_) {} }
    if (ledMesh && ledCanvas) ledTex = mk(ledTex, ledCanvas, ledMesh);
    if (reelsMesh && !reelsMesh.own) reelsMesh.tex = mk(reelsMesh.tex, reelsMesh.canvas, reelsMesh.mesh);
    if (posterL && posterL.userData.canvas) posterL.userData.tex = mk(posterL.userData.tex, posterL.userData.canvas, posterL);
    if (posterR && posterR.userData.canvas) posterR.userData.tex = mk(posterR.userData.tex, posterR.userData.canvas, posterR);
    for (const o of [docScreen, atmSign, bonusBox, ticketBox]) if (o && o.tex) o.tex = mk(o.tex, o.c, o.mesh);
    forceFrame = true;
    return true;
  }
  canvas.addEventListener('webglcontextlost', () => { ctxLost++; ctxLostNow = true; try { console.warn('[dp-room] CONTEXT LOST', screen, focusName, 'loaded', loaded.length); } catch (_) {} }, false);
  canvas.addEventListener('webglcontextrestored', () => {
    ctxLostNow = false;
    // 컨텍스트 복구 후 CanvasTexture 재생성 (LED · 슬롯 스크린 · 포스터 · ATM CRT)
    try { refreshCanvasTextures(); } catch (_) {}
    setTimeout(() => { try { refreshCanvasTextures(); forceFrame = true; } catch (_) {} }, 350);
    setTimeout(() => { try { refreshCanvasTextures(); forceFrame = true; } catch (_) {} }, 1100);
    forceFrame = true;
    try { console.warn('[dp-room] CONTEXT RESTORED'); } catch (_) {}
  }, false);
  renderer.setClearColor(0x030303, 1);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.86;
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
  scene.background = new T.Color(0x030303);
  // 깊은 암흑 안개(PS1/레트로 호러) — 구석 벽면이 어둠 속으로 스르르 사라진다
  scene.fog = new T.FogExp2(0x0a0c08, 0.155);
  const camera = new T.PerspectiveCamera(56, 1, 0.03, 60);
  camera.position.copy(cam.p); camera.lookAt(cam.t);

  // ── environment (metal reflections) — one small PMREM, built once (dim)
  let envRT = null;
  try {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#050403'); gr.addColorStop(0.4, '#120c06'); gr.addColorStop(0.5, '#4a3113');
    gr.addColorStop(0.58, '#b98a45'); gr.addColorStop(0.72, '#2c1c0a'); gr.addColorStop(1, '#030201');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
    for (const [x, y, r, col] of [[70, 42, 40, 'rgba(255,235,190,.8)'], [188, 56, 34, 'rgba(255,150,70,.5)'], [128, 96, 50, 'rgba(90,60,30,.35)']]) {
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

  // ── lights — v2.1: 전체 어둡게, 천장 램프 스포트라이트 1개 + 슬롯/ATM/전화만 살아난다
  const hemi = new T.HemisphereLight(0x4d5340, 0x050403, 0.06); scene.add(hemi);
  const spot = new T.SpotLight(0xffc98a, 30, 13, 0.34, 0.80, 1.55);
  spot.position.set(0.16, 3.06, 0.42); scene.add(spot); scene.add(spot.target);
  spot.target.position.set(0.10, 1.00, -1.10);
  const fillL = new T.PointLight(0xff9a48, 0.28, 8, 2); fillL.position.set(-1.5, 2.0, 0.9); scene.add(fillL);
  const rimL = new T.PointLight(0x3d4c6e, 0.14, 8, 2); rimL.position.set(1.7, 1.9, 0.6); scene.add(rimL);
  const slotL = new T.PointLight(0xffcf8a, 2.4, 3.2, 2); slotL.position.set(0.00, 1.36, -0.52); scene.add(slotL);
  const phoneL = new T.PointLight(0xffb45a, 0, 3.4, 2); phoneL.position.set(1.45, 1.5, -1.0); scene.add(phoneL);
  const curseL = new T.PointLight(0xff1822, 0, 6.5, 1.8); curseL.position.set(-0.22, 1.6, -0.25); scene.add(curseL);
  const doorL = new T.PointLight(0xfff1cf, 0, 8, 1.6); doorL.position.set(0.0, 1.6, -2.55); scene.add(doorL);
  const hatchL = new T.PointLight(0xff2a1a, 0, 3.2, 1.8); hatchL.position.set(0.0, 0.1, 0.55); scene.add(hatchL);
  const goldL = new T.PointLight(0xffc861, 0, 4.5, 2); goldL.position.set(0.3, 1.0, -2.2); scene.add(goldL);
  const atmL = new T.PointLight(0xffb45c, 4.2, 3.6, 2); atmL.position.set(-0.92, 1.35, -0.72); scene.add(atmL);
  const atmL2 = new T.PointLight(0xffd9b0, 2.2, 3.6, 2); atmL2.position.set(-1.5, 2.2, -0.6); scene.add(atmL2);
  const doorFill = new T.PointLight(0xffd8a0, 0.12, 4.5, 2); doorFill.position.set(-0.3, 1.9, -1.85); scene.add(doorFill);
  const hatchViewL = new T.PointLight(0xffd0a0, 0, 4.5, 2); hatchViewL.position.set(0.0, 1.35, 1.05); scene.add(hatchViewL);
  const btnL = new T.PointLight(0xff2a22, 1.3, 1.9, 2); btnL.position.set(0.40, 0.92, -0.62); scene.add(btnL);
  const posterLt = new T.PointLight(0xffd8a0, 2.6, 3.0, 2); posterLt.position.set(1.70, 1.9, -2.45); scene.add(posterLt);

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
  let hatchLid = null, hatchLidBaseY = 0, hatchShaft = null, hatchInner = null, doorPivot = null;
  let doorDark = null, doorGold = null, reelsMesh = null, reelsCtx = null;
  let drawerParts = [];
  let goldMesh = null;
  let curseTotem = null;
  // v2.1 additions
  let slotScreenGrp = null, slotScreenMesh = null, slotBezel = null;
  let posterL = null, posterR = null, posterLC = null, posterRC = null, posterSig = '';
  let redButton = null, redButtonDome = null, redButtonBaseY = 0, btnPressT = -1, btnReady = false;
  let drawerTop = null, drawerTopY = 0;
  let ledCanvas = null, ledCtx = null, ledTex = null, ledValue = '+0', ledTone = 'gold', ledMesh = null, posterData = null;
  let docScreen = null, atmSign = null, bonusBox = null, ticketBox = null, ticketPlane = null, ticketT = -1;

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
            m.envMapIntensity = id === 'room' ? 0.18 : id === 'arcade' ? 0.9 : (metalProp ? 1.7 : 1.1);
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
    if (opt.rotX) model.rotation.x = opt.rotX;
    if (opt.rotZ) model.rotation.z = opt.rotZ;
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
    return new T.Vector3(native[0] - (box.min.x + box.max.x) / 2, native[1] - box.min.y, native[2] - (box.min.z + box.max.z) / 2);
  }

  // ── 상단 LED 전광판 (도트 매트릭스) ───────────────────────────────────────
  function drawLed(text, tone) {
    if (!ledCtx || !ledCanvas) return;
    ledValue = String(text == null ? '+0' : text); ledTone = tone || 'gold';
    const DW = 512, DH = 128, W = ledCanvas.width, H = ledCanvas.height, g = ledCtx;
    const tmp = drawLed._tmp || (drawLed._tmp = document.createElement('canvas'));
    tmp.width = DW; tmp.height = DH;
    const tg = tmp.getContext('2d');
    tg.fillStyle = '#000'; tg.fillRect(0, 0, DW, DH);
    tg.fillStyle = '#fff'; tg.textAlign = 'center'; tg.textBaseline = 'middle';
    let fs = 108; tg.font = `900 ${fs}px Oswald, monospace`;
    while (tg.measureText(ledValue).width > DW - 16 && fs > 36) { fs -= 6; tg.font = `900 ${fs}px Oswald, monospace`; }
    tg.fillText(ledValue, DW / 2, DH / 2 + 6);
    let px;
    try { px = tg.getImageData(0, 0, DW, DH).data; } catch (_) { return; }
    const cols = 64, rows = 16, cw = DW / cols, ch = DH / rows;
    const pal = { gold: ['#ffb21e', '#fff0a8'], red: ['#ff2233', '#ffb0a0'], green: ['#39e27a', '#d0ffe0'], white: ['#f2ead2', '#ffffff'] };
    const pair = pal[ledTone] || pal.gold;
    g.setTransform(W / DW, 0, 0, H / DH, 0, 0);
    g.fillStyle = '#060505'; g.fillRect(0, 0, DW, DH);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x0 = Math.round(c * cw), y0 = Math.round(r * ch);
        let sum = 0, n = 0;
        for (let yy = y0; yy < Math.min(DH, y0 + ch); yy += 2) for (let xx = x0; xx < Math.min(DW, x0 + cw); xx += 2) { sum += px[(yy * DW + xx) * 4] / 255; n++; }
        const v = n ? sum / n : 0;
        const cx = (c + 0.5) * cw, cy = (r + 0.5) * ch, rad = Math.min(cw, ch) * 0.37;
        g.beginPath(); g.arc(cx, cy, rad, 0, 6.3);
        g.fillStyle = v > 0.34 ? (v > 0.62 ? pair[1] : pair[0]) : 'rgba(48,36,18,.34)';
        g.fill();
      }
    }
    // CRT 유리 비네트 + 미세 노이즈
    const vg = g.createRadialGradient(DW / 2, DH / 2, DH * 0.35, DW / 2, DH / 2, DW * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)');
    g.fillStyle = vg; g.fillRect(0, 0, DW, DH);
    g.fillStyle = 'rgba(0,0,0,.14)'; for (let yy = 0; yy < DH; yy += 4) g.fillRect(0, yy, DW, 1.4);
    g.setTransform(1, 0, 0, 1, 0, 0);
    try { ledTex.needsUpdate = true; } catch (_) {}
    forceFrame = true;
  }
  function setLed(text, tone) { if (String(text) === ledValue && (tone || 'gold') === ledTone) return; drawLed(text, tone); }

  // ── poster painters (CanvasTexture) ────────────────────────────────────────
  function posterPaper(g, W, H, seed) {
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, '#d8ccab'); gr.addColorStop(0.5, '#b6a987'); gr.addColorStop(1, '#7d7259');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // grime / stains
    let s = seed;
    const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    for (let i = 0; i < 90; i++) {
      const x = rnd() * W, y = rnd() * H, r = 6 + rnd() * 46;
      g.fillStyle = `rgba(${30 + rnd() * 30 | 0},${24 + rnd() * 20 | 0},${14 + rnd() * 10 | 0},${0.05 + rnd() * 0.16})`;
      g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill();
    }
    // worn border
    g.strokeStyle = 'rgba(30,22,14,.55)'; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10);
    g.strokeStyle = 'rgba(20,14,8,.5)'; g.lineWidth = 3; g.strokeRect(18, 18, W - 36, H - 36);
    // scratches
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(20,15,10,${0.06 + rnd() * 0.12})`; g.lineWidth = 1 + rnd() * 2;
      const x = rnd() * W, y = rnd() * H;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 120, y + (rnd() - 0.5) * 60); g.stroke();
    }
  }
  function posterHeader(g, W, y, kr, en) {
    g.fillStyle = '#7c1118'; g.fillRect(20, y, W - 40, 74);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(20, y + 60, W - 40, 14);
    g.fillStyle = '#f3e6c4'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = '900 44px Oswald, "Galmuri11", sans-serif';
    g.fillText(kr, 34, y + 30);
    g.font = '900 21px Oswald, "Galmuri11", sans-serif'; g.fillStyle = '#ffc75a';
    g.fillText(en, 36, y + 60);
    return y + 92;
  }
  function paintSymbolPoster(g, W, H, data) {
    posterPaper(g, W, H, 4711);
    let y = posterHeader(g, W, 22, '심볼 단가 · 확률', 'SYMBOL PAYOUT · ODDS');
    const rows = data.symbols || [];
    const top = y, rowH = Math.floor((H - y - 76) / Math.max(1, rows.length));
    for (let i = 0; i < rows.length; i++) {
      const s = rows[i], ry = top + i * rowH;
      if (i % 2 === 0) { g.fillStyle = 'rgba(40,28,14,.10)'; g.fillRect(26, ry, W - 52, rowH - 4); }
      g.fillStyle = s.color || '#333'; g.beginPath(); g.arc(56, ry + rowH * 0.5, 17, 0, 6.3); g.fill();
      g.strokeStyle = 'rgba(20,14,8,.8)'; g.lineWidth = 4; g.stroke();
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillStyle = '#1d150c'; g.font = `900 ${Math.min(46, Math.round(rowH * 0.56))}px "Galmuri11", Oswald, sans-serif`;
      g.fillText(s.name, 86, ry + rowH * 0.5 + 2);
      g.textAlign = 'right';
      g.fillStyle = '#7c1118'; g.font = `900 ${Math.min(44, Math.round(rowH * 0.52))}px Oswald, monospace`;
      g.fillText(`×${s.unit}`, W - 150, ry + rowH * 0.5 + 2);
      g.fillStyle = '#23301e'; g.font = `900 ${Math.min(40, Math.round(rowH * 0.46))}px Oswald, monospace`;
      g.fillText(`${(s.prob).toFixed(1)}%`, W - 34, ry + rowH * 0.5 + 2);
    }
    g.fillStyle = 'rgba(20,14,8,.78)'; g.fillRect(24, H - 70, W - 48, 46);
    g.fillStyle = '#ffd15c'; g.textAlign = 'center'; g.font = '900 25px "Galmuri11", Oswald, sans-serif';
    g.fillText(`D${data.deadline} · 붉은 6 ${data.cursePct}%`, W / 2, H - 46);
    retroFinish(g, W, H);
  }
  function paintPatternPoster(g, W, H, data) {
    posterPaper(g, W, H, 9963);
    let y = posterHeader(g, W, 22, '패턴 배수표', 'PATTERN MULTIPLIER');
    const rows = data.patterns || [];
    const top = y, rowH = Math.floor((H - y - 76) / Math.max(1, rows.length));
    for (let i = 0; i < rows.length; i++) {
      const p = rows[i], ry = top + i * rowH;
      const locked = !!p.locked;
      if (i % 2 === 0) { g.fillStyle = 'rgba(40,28,14,.10)'; g.fillRect(26, ry, W - 52, rowH - 3); }
      if (p.id === 'jackpot') { g.fillStyle = 'rgba(124,17,24,.22)'; g.fillRect(26, ry, W - 52, rowH - 3); }
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillStyle = locked ? 'rgba(60,52,40,.55)' : (p.id === 'jackpot' ? '#7c1118' : '#1d150c');
      g.font = `900 ${Math.min(40, Math.round(rowH * 0.50))}px Oswald, "Galmuri11", sans-serif`;
      g.fillText(p.name, 36, ry + rowH * 0.5 + 1);
      g.fillStyle = locked ? 'rgba(60,52,40,.55)' : '#3b2e1c';
      g.font = `700 ${Math.min(26, Math.round(rowH * 0.32))}px "Galmuri11", sans-serif`;
      g.fillText(locked ? '성역 전용' : p.kr, 36 + Math.min(W * 0.52, 250), ry + rowH * 0.5 + 2);
      g.textAlign = 'right';
      g.fillStyle = locked ? 'rgba(60,52,40,.55)' : (p.id === 'jackpot' ? '#7c1118' : '#23301e');
      g.font = `900 ${Math.min(42, Math.round(rowH * 0.54))}px Oswald, monospace`;
      g.fillText(`×${p.mult}`, W - 34, ry + rowH * 0.5 + 2);
    }
    g.fillStyle = 'rgba(20,14,8,.78)'; g.fillRect(24, H - 70, W - 48, 46);
    g.fillStyle = '#ffd15c'; g.textAlign = 'center'; g.font = '900 23px "Galmuri11", Oswald, sans-serif';
    g.fillText('S형 2연 ×0.5 = 백색 전화 성역', W / 2, H - 46);
    retroFinish(g, W, H);
  }
  function retroFinish(g, W, H, scan = 4, alpha = 0.10) {
    // 미세 CRT 스캔라인 + 가장자리 번인 비네트 + 미세 노이즈 (디자인 좌표계)
    g.fillStyle = `rgba(0,0,0,${alpha})`;
    for (let yy = 0; yy < H; yy += scan) g.fillRect(0, yy, W, Math.max(1, scan * 0.42));
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.34, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.75, 'rgba(0,0,0,.10)'); vg.addColorStop(1, 'rgba(10,6,2,.46)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    let s0 = (W * 31 + H * 17) % 9973;
    const rnd = () => { s0 = (s0 * 9301 + 49297) % 233280; return s0 / 233280; };
    for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '255,240,210' : '0,0,0'},${0.03 + rnd() * 0.06})`; g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2.4, 1 + rnd() * 2.4); }
  }
  function updatePosters(data) {
    if (!posterLC || !data) return false;
    const sig = JSON.stringify(data);
    if (sig === posterSig) return false;
    posterSig = sig; posterData = data;
    try {
      const lr = posterL.userData.retro, rr = posterR.userData.retro;
      posterLC.setTransform(lr.sx, 0, 0, lr.sy, 0, 0); paintSymbolPoster(posterLC, 512, 650, data); posterLC.setTransform(1, 0, 0, 1, 0, 0);
      posterRC.setTransform(rr.sx, 0, 0, rr.sy, 0, 0); paintPatternPoster(posterRC, 640, 810, data); posterRC.setTransform(1, 0, 0, 1, 0, 0);
      posterL.userData.tex.needsUpdate = true;
      posterR.userData.tex.needsUpdate = true;
      forceFrame = true;
      return true;
    } catch (e) { try { console.warn('[dp-room poster]', e && e.message); } catch (_) {} return false; }
  }

  // ── ATM CRT · 기한 전광판 · 기한 보너스 박스 · 티켓 배출기 painters ─────────────
  function paintAtmCrt(g, W, H, d) {
    g.fillStyle = '#080605'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#3a2410'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);
    if (!d) {
      g.fillStyle = '#ff8a1e'; g.font = '900 56px Oswald, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('CASH GRAB · ATM', W / 2, H / 2 + 2);
      return;
    }
    const O = '#ff9a22', O2 = '#ffd27a', R = '#ff3b30';
    g.textBaseline = 'middle';
    const skull = (x, y) => { g.fillStyle = R; g.beginPath(); g.arc(x, y - 3, 13, 0, 6.3); g.fill(); g.fillRect(x - 7, y + 6, 14, 8); g.fillStyle = '#0a0806'; g.beginPath(); g.arc(x - 5, y - 3, 3.4, 0, 6.3); g.fill(); g.beginPath(); g.arc(x + 5, y - 3, 3.4, 0, 6.3); g.fill(); g.fillRect(x - 1, y + 3, 2, 4); };
    skull(26, 34); skull(W - 26, 34);
    g.textAlign = 'left'; g.fillStyle = O2; g.font = '900 36px "Galmuri11", sans-serif'; g.fillText(`${d.roundsLeft}라운드 남음`, 58, 36);
    g.fillStyle = 'rgba(255,150,30,.4)'; g.fillRect(14, 62, W - 28, 3);
    const rows = [['채무:', d.debt], ['입금 금액:', d.atm], ['이자:', `${d.rate}% (${d.est})`]];
    let y = 94;
    for (const [k, v] of rows) {
      g.textAlign = 'left'; g.fillStyle = O; g.font = '900 32px "Galmuri11", sans-serif'; g.fillText(k, 16, y);
      g.textAlign = 'right'; g.fillStyle = O2; g.font = '900 36px Oswald, monospace'; g.fillText(String(v), W - 16, y);
      y += 48;
    }
    retroFinish(g, W, H, 4, 0.16);
  }
  function paintAtmSign(g, W, H, deadline) {
    g.fillStyle = '#070605'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#241b10'; g.lineWidth = 5; g.strokeRect(3, 3, W - 6, H - 6);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ff8f1a'; g.font = '900 62px "Galmuri11", Oswald, sans-serif';
    g.fillText(`기한 #${deadline}`, W / 2, H / 2 + 4);
    retroFinish(g, W, H, 4, 0.16);
  }
  function paintBonusBox(g, W, H, d) {
    g.fillStyle = '#3a3428'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#8a8264'; g.fillRect(6, 6, W - 12, 56);
    g.fillStyle = '#1b1811'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 36px "Galmuri11", sans-serif'; g.fillText('기한 보너스', W / 2, 36);
    g.fillStyle = '#0a0806'; g.fillRect(16, 74, W - 32, H - 100);
    g.strokeStyle = '#5a523a'; g.lineWidth = 4; g.strokeRect(16, 74, W - 32, H - 100);
    g.textAlign = 'right'; g.fillStyle = '#ffb21e'; g.font = '900 56px Oswald, monospace';
    g.fillText(String(d.coin), W - 78, 132);
    g.fillStyle = '#ff3b30'; g.font = '900 30px "Galmuri11", sans-serif'; g.textAlign = 'center'; g.fillText('₵', W - 44, 132);
    g.textAlign = 'right'; g.fillStyle = '#ffe066'; g.font = '900 56px Oswald, monospace';
    g.fillText(String(d.ticket), W - 78, 210);
    g.fillStyle = '#f5d90a'; g.font = '900 32px "Galmuri11", sans-serif'; g.textAlign = 'center'; g.fillText('🎟', W - 44, 210);
    retroFinish(g, W, H, 4, 0.15);
  }
  function paintTicketBox(g, W, H, held) {
    g.fillStyle = '#3a3428'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#cfc59c'; g.fillRect(20, 24, W - 40, 58);
    g.fillStyle = '#16130d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 44px "Galmuri11", sans-serif';
    g.fillText('티켓', W / 2, 54);
    g.fillStyle = '#070605'; g.fillRect(28, 110, W - 56, 30);   // slot
    g.strokeStyle = '#8a8264'; g.lineWidth = 4; g.strokeRect(28, 110, W - 56, 30);
    g.fillStyle = '#0a0806'; g.fillRect(30, 170, W - 60, 60);
    g.fillStyle = '#ffe066'; g.font = '900 44px Oswald, monospace'; g.textAlign = 'right'; g.fillText(`×${held}`, W - 40, 200);
    retroFinish(g, W, H, 4, 0.15);
  }
  let atmSig = '';
  function updateAtm(d) {
    if (!docScreen || !d) return false;
    const sig = JSON.stringify(d);
    if (sig === atmSig) return false;
    atmSig = sig;
    try {
      docScreen.refresh((o) => paintAtmCrt(o.g, 640, 234, d));
      atmSign.refresh((o) => paintAtmSign(o.g, 512, 128, d.deadline));
      bonusBox.refresh((o) => paintBonusBox(o.g, 256, 300, { coin: d.bonusCoin, ticket: d.bonusTicket }));
      ticketBox.refresh((o) => paintTicketBox(o.g, 256, 256, d.tickets));
      forceFrame = true;
      return true;
    } catch (e) { try { console.warn('[dp-room atm]', e && e.message); } catch (_) {} return false; }
  }

  function buildScene() {
    if (gltfs.room) {
      const r = addHolder('room', gltfs.room, { scale: 0.01, pos: [0, 0, 0], floor: true });
      roomHolder = r.holder;
      r.model.traverse((o) => { if (/theDoor/i.test(o.name || '') || /chair/i.test(o.name || '')) o.visible = false; });
    }
    if (gltfs.arcade) {
      const s = addHolder('arcade', gltfs.arcade, { scale: SLOT_SCALE, pos: SLOT_POS, floor: true });
      slotHolder = s.holder;
      // holder-local = model world + (0, +1, 0) because addHolder(floor:true) lifts the model to y=0
      // ── 중앙 오목 CRT 창 안에 5×3 릴 스크린을 완벽 매립 (돌출 0) + 얇은 다크 메탈 베젤
      const crt = ARC.CRT;
      const sw = crt.w - 0.008;           // screen width inside the CRT window
      const sh = sw * 0.6;                // 5:3
      const bh = (crt.h - sh) / 2;        // top/bottom bezel (letterbox inside the 4:3 CRT recess)
      const grp = new T.Group();
      grp.position.set(crt.cx, crt.cy + 1, crt.z + 0.006);
      s.holder.add(grp);
      const mDark = new T.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.4, metalness: 0.85, envMapIntensity: 1.3 });
      const backMat = new T.MeshStandardMaterial({ color: 0x050506, roughness: 0.92, metalness: 0.2 });
      const back = new T.Mesh(new T.PlaneGeometry(crt.w + 0.004, crt.h + 0.004), backMat);
      back.position.set(0, 0, -0.003); grp.add(back);
      const bt = new T.Mesh(new T.PlaneGeometry(crt.w + 0.01, bh), mDark); bt.position.set(0, (sh + bh) / 2, 0.002); grp.add(bt);
      const bb = new T.Mesh(new T.PlaneGeometry(crt.w + 0.01, bh), mDark); bb.position.set(0, -(sh + bh) / 2, 0.002); grp.add(bb);
      const bl = new T.Mesh(new T.PlaneGeometry(0.006, sh), mDark); bl.position.set(-(sw + 0.006) / 2, 0, 0.002); grp.add(bl);
      const br = new T.Mesh(new T.PlaneGeometry(0.006, sh), mDark); br.position.set((sw + 0.006) / 2, 0, 0.002); grp.add(br);
      const rimMat = new T.MeshBasicMaterial({ color: 0x3a2408, toneMapped: false });
      const rimT = new T.Mesh(new T.PlaneGeometry(sw, 0.008), rimMat); rimT.position.set(0, sh / 2 + 0.004, 0.0035); grp.add(rimT);
      const rimB = new T.Mesh(new T.PlaneGeometry(sw, 0.008), rimMat); rimB.position.set(0, -sh / 2 - 0.004, 0.0035); grp.add(rimB);

      const reelCanvas = document.createElement('canvas'); reelCanvas.width = 750; reelCanvas.height = 450;
      reelsCtx = reelCanvas.getContext('2d');
      reelsCtx.fillStyle = '#0b0907'; reelsCtx.fillRect(0, 0, 750, 450);
      reelsCtx.fillStyle = 'rgba(255,190,90,.25)'; reelsCtx.font = 'bold 900 120px monospace'; reelsCtx.textAlign = 'center';
      reelsCtx.fillText('7 7 7', 375, 300);
      const reelsTex = new T.CanvasTexture(reelCanvas);
      reelsTex.colorSpace = T.SRGBColorSpace;
      reelsTex.generateMipmaps = false; reelsTex.minFilter = T.NearestFilter; reelsTex.magFilter = T.NearestFilter;
      const screenMat = new T.MeshBasicMaterial({ map: reelsTex, toneMapped: false });
      const screen = new T.Mesh(new T.PlaneGeometry(sw, sh), screenMat);
      screen.position.set(0, 0, 0.001); screen.userData.dpId = 'slot';
      grp.add(screen);
      slotScreenGrp = grp; slotScreenMesh = screen; slotBezel = [bt, bb, bl, br];
      reelsMesh = { mesh: screen, canvas: reelCanvas, ctx: reelsCtx, tex: reelsTex, own: true };

      // ── 상단 검정 LED 전광판 창 (실시간 +376 도트 숫자)
      const ledC = document.createElement('canvas'); ledC.width = 384; ledC.height = 96;
      ledCanvas = ledC; ledCtx = ledC.getContext('2d');
      ledTex = new T.CanvasTexture(ledC); ledTex.colorSpace = T.SRGBColorSpace;
      ledTex.generateMipmaps = false; ledTex.minFilter = T.NearestFilter; ledTex.magFilter = T.NearestFilter;
      const ledMat = new T.MeshBasicMaterial({ map: ledTex, toneMapped: false, fog: false });
      const led = new T.Mesh(new T.PlaneGeometry(ARC.LED.w - 0.01, ARC.LED.h - 0.008), ledMat);
      led.position.set(ARC.LED.cx, ARC.LED.cy + 1, ARC.LED.z + 0.006);
      s.holder.add(led); ledMesh = led;
      drawLed('+0', 'gold');

      // ── 전면 받침대 물리 [버튼] — 내장 흰 버튼 위에 붉은 돔 캡
      const domeMat = new T.MeshStandardMaterial({ color: 0xc4141c, roughness: 0.3, metalness: 0.2, emissive: 0xff1a1a, emissiveIntensity: 0.35 });
      const dome = new T.Mesh(new T.SphereGeometry(0.112, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
      dome.scale.set(1, 0.62, 1);
      dome.position.set(ARC.BTN.x, ARC.BTN.y + 1 + 0.03, ARC.BTN.z);
      dome.userData.dpId = 'slotbtn'; dome.frustumCulled = false;
      s.holder.add(dome);
      redButtonDome = dome; redButtonBaseY = dome.position.y;
      redButton = s.holder;
      btnL.position.set(SLOT_POS[0] + ARC.BTN.x * SLOT_SCALE, 0.86, SLOT_POS[2] + ARC.BTN.z * SLOT_SCALE + 0.22);
      interactive.push(s.holder);
    }
    if (gltfs.lantern) {
      const l = addHolder('lantern', gltfs.lantern, { scale: 0.09, pos: [1.28, 3.13 - 17.3 * 0.09, 1.42], rotY: 0.6 });
      lanternHolder = l.holder;
    }
    if (gltfs.atm) {
      const a = addHolder('atm', gltfs.atm, { scale: 0.80, pos: [-1.78, 0.0, -1.50], rotY: 0.5, floor: true });
      atmHolder = a.holder;
      interactive.push(atmHolder);
      const atmFace = new T.PointLight(0xffb060, 2.6, 3.6, 1.7); atmFace.position.set(0.2, 1.65, 1.05); atmHolder.add(atmFace);
      const atmFace2 = new T.PointLight(0xff9a40, 1.2, 3.0, 1.7); atmFace2.position.set(-0.45, 1.5, 0.8); atmHolder.add(atmFace2);
      // ── v2.1: ATM 자체 CRT 스크린(주황/검정) — 실시간 변동 + 기한 #N 전광판 + 기한 보너스 박스 + 티켓 배출기
      // local = native + (0.105, 0, -0.0157)
      const mkScreen = (dw, dh, bw, pw, ph, px, py, pz, drawFn) => {
        const bh = Math.round(bw * dh / dw);
        const c = document.createElement('canvas'); c.width = bw; c.height = bh;
        const g = c.getContext('2d');
        const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
        tex.generateMipmaps = false; tex.minFilter = T.NearestFilter; tex.magFilter = T.NearestFilter;
        const mat = new T.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false });
        const mesh = new T.Mesh(new T.PlaneGeometry(pw, ph), mat);
        mesh.position.set(px, py, pz);
        const frame = new T.Mesh(new T.BoxGeometry(pw + 0.03, ph + 0.03, 0.03), new T.MeshStandardMaterial({ color: 0x101110, roughness: 0.55, metalness: 0.6 }));
        frame.position.set(px, py, pz - 0.065);
        atmHolder.add(frame); atmHolder.add(mesh);
        const obj = { c, g, tex, mesh, frame, dw, dh, sx: bw / dw, sy: bh / dh, last: null };
        obj.refresh = (fn) => {
          if (fn) obj.last = fn;
          obj.g.setTransform(obj.sx, 0, 0, obj.sy, 0, 0);
          if (obj.last) obj.last(obj);
          obj.g.setTransform(1, 0, 0, 1, 0, 0);
          try { obj.tex.needsUpdate = true; } catch (_) {}
        };
        obj.refresh(drawFn);
        return obj;
      };
      const doc = mkScreen(640, 234, 420, 0.83, 0.303, 0.105, 1.665, 0.297, (o) => paintAtmCrt(o.g, 640, 234, null));
      docScreen = doc;
      const sign = mkScreen(512, 128, 340, 0.62, 0.155, 0.105, 2.215, 0.312, (o) => paintAtmSign(o.g, 512, 128, 1));
      atmSign = sign;
      const bonus = mkScreen(256, 300, 180, 0.27, 0.316, -0.93, 1.66, 0.455, (o) => paintBonusBox(o.g, 256, 300, { coin: 0, ticket: 0 }));
      bonusBox = bonus;
      const tbox = mkScreen(256, 256, 170, 0.27, 0.27, -0.93, 1.24, 0.455, (o) => paintTicketBox(o.g, 256, 256, 0));
      ticketBox = tbox;
      // ticket that pops out of the dispenser slot on round end
      const tp = new T.Mesh(new T.PlaneGeometry(0.17, 0.075), new T.MeshBasicMaterial({ color: 0xffe066, toneMapped: false, fog: false }));
      tp.position.set(-0.93, 1.30, 0.50); tp.visible = false; atmHolder.add(tp); ticketPlane = tp;
    }
    if (gltfs.drawer) {
      const d = addHolder('drawer', gltfs.drawer, { scale: 0.40, pos: [1.74, 0.0, -1.30], rotY: -2.0, floor: true });
      drawerHolder = d.holder;
      interactive.push(drawerHolder);
      d.holder.updateMatrixWorld(true);
      // drawer slide-open groups (local x > 0.66)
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
          const dirLocal = new T.Vector3(1, 0, 0).applyQuaternion(q).normalize();
          st.nodes.push({ node, base, dirLocal });
        }
        drawerParts.push(st);
      }
      // ── v2.1: real drawer top from Box3().max.y + exact grounding of every table-top prop
      d.holder.updateMatrixWorld(true);
      const topBox = new T.Box3().setFromObject(d.holder);
      drawerTopY = topBox.max.y;                                 // 실제 wooden_drawer 윗판 높이
      drawerTop = new T.Vector3(1.74, drawerTopY, -1.30);
      // top plate native rect: x -0.7..0.7, z -1.5..1.5, y 2.051 → holder-local (re-centered)
      const topLocal = (af, bf) => new T.Vector3((-0.7 - d.center.x) + af * 1.4, 2.051 - d.box.min.y, (-1.5 - d.center.z) + bf * 3.0);
      const topWorld = (af, bf) => d.holder.localToWorld(topLocal(af, bf));
      const placeTop = (id, af, bf, opt = {}) => {
        if (!gltfs[id]) return null;
        const p = topWorld(af, bf);
        const r = addHolder(id, gltfs[id], Object.assign({ pos: [p.x, p.y, p.z], floor: true }, opt));
        r.holder.updateMatrixWorld(true);
        const bb = new T.Box3().setFromObject(r.holder);
        r.holder.position.y += (drawerTopY + 0.005) - bb.min.y;   // min.y = drawer.max.y + 0.005
        r.holder.updateMatrixWorld(true);
        return r;
      };
      // local long axis of the cabinet top in world → orient prop long axes along it
      const longYaw = Math.atan2(-0.909, -0.416); // world dir of drawer-local +z
      // phone — long axis along the cabinet top; fits fully inside the top plate
      const ph = placeTop('phone', 0.50, 0.62, { scale: 0.0011, rotY: longYaw + Math.PI / 2 + 0.06 });
      if (ph) { phoneHolder = ph.holder; interactive.push(phoneHolder); phoneL.position.set(1.46, drawerTopY + 0.45, -1.02); }
      const ct = placeTop('cthulhu', 0.24, 0.11, { scale: 0.24, rotY: 2.1 });
      if (ct) {
        cthulhuHolder = ct.holder;
        const ct2 = gltfs.cthulhu.scene.clone(true);
        curseTotem = new T.Group(); curseTotem.add(ct2); ct2.updateMatrixWorld(true);
        const cb = new T.Box3().setFromObject(ct2); const cc = cb.getCenter(new T.Vector3()); ct2.position.sub(cc);
        curseTotem.scale.setScalar(0.5); curseTotem.position.set(0.40, 1.00, -0.48); curseTotem.rotation.y = 0.30; curseTotem.visible = false; scene.add(curseTotem);
        prep(ct2, 'cthulhu');
      }
      const bl2 = placeTop('bell', 0.52, 0.17, { scale: 1.5, rotY: 0.3 });
      if (bl2) bellHolder = bl2.holder;
      const gb = placeTop('goldbar', 0.46, 0.87, { scale: 0.08, rotY: 0.35 });
      if (gb) goldbarHolder = gb.holder;
      const hs = placeTop('horseshoe', 0.80, 0.40, { scale: 0.0015, rotY: 1.2 });
      if (hs) horseshoeHolder = hs.holder;
      const dc = placeTop('dice', 0.20, 0.34, { scale: 0.042, rotY: 0.6 });
      if (dc) diceHolder = dc.holder;
      const sk = placeTop('skey', 0.22, 0.80, { scale: 0.00056, rotY: longYaw + 0.15, rotZ: Math.PI / 2 });
      if (sk) skeyHolder = sk.holder;
      const dm = placeTop('diamond', 0.82, 0.13, { scale: 0.042, rotY: 0.4 });
      if (dm) diamondHolder = dm.holder;
    }
    if (gltfs.hatch) {
      const h = addHolder('hatch', gltfs.hatch, { scale: 1.15, pos: [0.0, 0.0, 0.62], rotY: Math.PI, floor: true });
      hatchHolder = h.holder;
      interactive.push(hatchHolder);
      const lid = h.model.getObjectByName('HatchDoor_Hatch_0');
      if (lid) {
        h.holder.updateMatrixWorld(true);
        h.holder.attach(lid);            // keep world transform, now animatable in holder space
        hatchLid = lid; hatchLidBaseY = lid.position.y;
      }
      // ── v2.1: rectangular dark shaft that exactly fits the hatch frame opening (no flat disc)
      // opening = lid footprint in holder-local coords
      const lidBox = new T.Box3().setFromObject(lid || h.holder);
      const lbMin = h.holder.worldToLocal(lidBox.min.clone());
      const lbMax = h.holder.worldToLocal(lidBox.max.clone());
      const x0 = Math.min(lbMin.x, lbMax.x), x1 = Math.max(lbMin.x, lbMax.x);
      const z0 = Math.min(lbMin.z, lbMax.z), z1 = Math.max(lbMin.z, lbMax.z);
      const topY = 0.331;                // frame top (local)
      const depth = 0.36;                // 프레임 아래 → 바닥(y=0) 살짝 아래까지 (바닥은 암흑 평면으로 덮음)
      const sw2 = x1 - x0, sd2 = z1 - z0;
      hatchInner = { x0, x1, z0, z1, topY, depth };
      // vertical dark gradient texture (top grime → pitch black)
      const sc = document.createElement('canvas'); sc.width = 64; sc.height = 256;
      const sg = sc.getContext('2d');
      const sgr = sg.createLinearGradient(0, 0, 0, 256);
      sgr.addColorStop(0, '#17130e'); sgr.addColorStop(0.14, '#0b0907'); sgr.addColorStop(0.34, '#040302'); sgr.addColorStop(1, '#000000');
      sg.fillStyle = sgr; sg.fillRect(0, 0, 64, 256);
      for (let i = 0; i < 220; i++) { sg.fillStyle = `rgba(0,0,0,${Math.random() * 0.25})`; sg.fillRect(Math.random() * 64, Math.random() * 256, 2 + Math.random() * 6, 3 + Math.random() * 14); }
      const shaftTex = new T.CanvasTexture(sc); shaftTex.colorSpace = T.SRGBColorSpace;
      const shaftMat = new T.MeshBasicMaterial({ map: shaftTex, side: T.BackSide, fog: false });
      const shaftBox = new T.Group();
      const shaft = new T.Mesh(new T.BoxGeometry(sw2, depth, sd2), shaftMat);
      shaft.position.set((x0 + x1) / 2, topY - depth / 2, (z0 + z1) / 2);
      shaftBox.add(shaft);
      // 바닥 구멍: 방 바닥(나무) 위를 덮는 순수 암흑 평면 (살짝 번인 비네트)
      const vc = document.createElement('canvas'); vc.width = 128; vc.height = 128;
      const vg2 = vc.getContext('2d');
      vg2.fillStyle = '#000000'; vg2.fillRect(0, 0, 128, 128);
      const vgr = vg2.createRadialGradient(64, 64, 6, 64, 64, 86);
      vgr.addColorStop(0, 'rgba(0,0,0,1)'); vgr.addColorStop(0.62, 'rgba(6,5,4,0.9)'); vgr.addColorStop(1, 'rgba(22,17,11,1)');
      vg2.fillStyle = vgr; vg2.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 90; i++) { vg2.fillStyle = `rgba(0,0,0,${0.2 + Math.random() * 0.4})`; vg2.fillRect(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 8, 2 + Math.random() * 8); }
      const voidTex = new T.CanvasTexture(vc); voidTex.colorSpace = T.SRGBColorSpace;
      const voidPlane = new T.Mesh(new T.PlaneGeometry(sw2 - 0.012, sd2 - 0.012), new T.MeshBasicMaterial({ map: voidTex, fog: false, color: 0x1a1a1a }));
      voidPlane.rotation.x = -Math.PI / 2;
      voidPlane.position.set((x0 + x1) / 2, 0.012, (z0 + z1) / 2);
      shaftBox.add(voidPlane);
      hatchShaft = shaftBox; shaftBox.visible = false;
      h.holder.add(shaftBox);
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
      // ── v2.1: dark corridor backbox right behind the door (bars window never shows the concrete wall)
      const dc2 = document.createElement('canvas'); dc2.width = 256; dc2.height = 384;
      const dg2 = dc2.getContext('2d');
      const dgr = dg2.createRadialGradient(128, 150, 10, 128, 190, 250);
      dgr.addColorStop(0, '#0d0c0a'); dgr.addColorStop(0.55, '#060605'); dgr.addColorStop(1, '#000000');
      dg2.fillStyle = dgr; dg2.fillRect(0, 0, 256, 384);
      for (let i = 0; i < 40; i++) { dg2.fillStyle = `rgba(0,0,0,${0.1 + Math.random() * 0.3})`; dg2.fillRect(Math.random() * 256, Math.random() * 384, 4 + Math.random() * 30, 2 + Math.random() * 60); }
      const darkTex = new T.CanvasTexture(dc2); darkTex.colorSpace = T.SRGBColorSpace;
      const darkMat = new T.MeshBasicMaterial({ map: darkTex, fog: false });
      doorDark = new T.Mesh(new T.PlaneGeometry(1.9, 3.1), darkMat);
      doorDark.position.set(0.0, 1.5, -2.934); scene.add(doorDark);
      // golden corridor revealed on escape
      const gc2 = document.createElement('canvas'); gc2.width = 256; gc2.height = 384;
      const gg2 = gc2.getContext('2d');
      const ggr = gg2.createRadialGradient(128, 170, 8, 128, 200, 250);
      ggr.addColorStop(0, '#e8b558'); ggr.addColorStop(0.32, '#b47a26'); ggr.addColorStop(0.68, '#5a3410'); ggr.addColorStop(1, '#0b0602');
      gg2.fillStyle = ggr; gg2.fillRect(0, 0, 256, 384);
      gg2.fillStyle = 'rgba(40,20,4,.45)'; gg2.fillRect(0, 0, 26, 384); gg2.fillRect(230, 0, 26, 384);
      gg2.fillStyle = 'rgba(40,20,4,.3)'; gg2.fillRect(0, 0, 256, 26); gg2.fillRect(0, 358, 256, 26);
      for (let i = 0; i < 9; i++) { gg2.fillStyle = `rgba(255,230,180,${0.03 + Math.random() * 0.06})`; gg2.fillRect(30 + i * 24, 40, 8, 300); }
      const vgd = gg2.createRadialGradient(128, 180, 40, 128, 192, 250); vgd.addColorStop(0, 'rgba(0,0,0,0)'); vgd.addColorStop(1, 'rgba(0,0,0,.72)'); gg2.fillStyle = vgd; gg2.fillRect(0, 0, 256, 384);
      const goldTex = new T.CanvasTexture(gc2); goldTex.colorSpace = T.SRGBColorSpace;
      const goldMat = new T.MeshBasicMaterial({ map: goldTex, fog: false, transparent: true, opacity: 0 });
      doorGold = new T.Mesh(new T.PlaneGeometry(1.34, 2.9), goldMat);
      doorGold.position.set(0.0, 1.45, -2.926); doorGold.visible = false; scene.add(doorGold);
    }
    // ── v2.1: wall posters (실시간 갱신 CanvasTexture) — left: 심볼 단가·확률 / right: 패턴 배수표
    {
      const mk = (dw, dh, bw, cx, cy, pw, ph) => {
        const bh = Math.round(bw * dh / dw);
        const c = document.createElement('canvas'); c.width = bw; c.height = bh;
        const g = c.getContext('2d');
        g.fillStyle = '#b6a987'; g.fillRect(0, 0, bw, bh);
        const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
        tex.generateMipmaps = false; tex.minFilter = T.NearestFilter; tex.magFilter = T.NearestFilter;
        const mat = new T.MeshBasicMaterial({ map: tex, fog: false, toneMapped: false });
        const mesh = new T.Mesh(new T.PlaneGeometry(pw, ph), mat);
        mesh.position.set(cx, cy, -2.925);
        mesh.userData.tex = tex; mesh.userData.canvas = c;
        mesh.userData.retro = { dw, dh, sx: bw / dw, sy: bh / dh };
        scene.add(mesh);
        return { mesh, g, c };
      };
      const L = mk(512, 650, 400, -1.36, 1.76, 0.50, 0.635);
      const R = mk(640, 810, 400, 1.78, 1.84, 0.72, 0.911);
      posterL = L.mesh; posterLC = L.g; posterR = R.mesh; posterRC = R.g;
      const lr = posterL.userData.retro, rr = posterR.userData.retro;
      posterLC.setTransform(lr.sx, 0, 0, lr.sy, 0, 0); paintSymbolPoster(posterLC, 512, 650, { symbols: [], deadline: 1, cursePct: 0 }); posterLC.setTransform(1, 0, 0, 1, 0, 0);
      posterRC.setTransform(rr.sx, 0, 0, rr.sy, 0, 0); paintPatternPoster(posterRC, 640, 810, { patterns: [] }); posterRC.setTransform(1, 0, 0, 1, 0, 0);
      posterL.userData.tex.needsUpdate = true; posterR.userData.tex.needsUpdate = true;
    }
    // ── v2.1: physical big red [버튼] next to the slot machine (hazard base + red dome)
    {
      const grp = new T.Group();
      grp.position.set(-0.62, 0.0, -1.06);
      // hazard stripe base
      const hc = document.createElement('canvas'); hc.width = 256; hc.height = 64;
      const hg = hc.getContext('2d');
      hg.fillStyle = '#e8b41c'; hg.fillRect(0, 0, 256, 64);
      hg.fillStyle = '#141210';
      for (let i = -64; i < 256; i += 44) { hg.beginPath(); hg.moveTo(i, 64); hg.lineTo(i + 22, 64); hg.lineTo(i + 54, 0); hg.lineTo(i + 32, 0); hg.closePath(); hg.fill(); }
      const htex = new T.CanvasTexture(hc); htex.colorSpace = T.SRGBColorSpace; htex.wrapS = T.RepeatWrapping; htex.repeat.set(3, 1);
      const baseMat = new T.MeshStandardMaterial({ map: htex, roughness: 0.7, metalness: 0.25 });
      const base = new T.Mesh(new T.CylinderGeometry(0.20, 0.235, 0.07, 28), baseMat); base.position.y = 0.035; grp.add(base);
      const steel = new T.MeshStandardMaterial({ color: 0x2b2c30, roughness: 0.45, metalness: 0.85, envMapIntensity: 1.4 });
      const stem = new T.Mesh(new T.CylinderGeometry(0.05, 0.065, 0.78, 18), steel); stem.position.y = 0.46; grp.add(stem);
      const head = new T.Mesh(new T.CylinderGeometry(0.17, 0.185, 0.11, 28), steel); head.position.y = 0.90; grp.add(head);
      const domeMat = new T.MeshStandardMaterial({ color: 0xc4141c, roughness: 0.32, metalness: 0.18, emissive: 0xff1a1a, emissiveIntensity: 0.35 });
      const dome = new T.Mesh(new T.SphereGeometry(0.135, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
      dome.scale.set(1, 0.62, 1); dome.position.y = 0.955;
      grp.add(dome);
      grp.userData.dpId = 'slotbtn';
      grp.traverse((o) => { if (o.isMesh) { o.userData.dpId = 'slotbtn'; o.frustumCulled = false; } });
      scene.add(grp);
      interactive.push(grp);
      redButton = grp; redButtonDome = dome; redButtonBaseY = 0.955;
    }
    if (gltfs.coins) {
      const c = addHolder('coins', gltfs.coins, { scale: 0.6, pos: [-0.86, 0.012, -0.52], rotY: 0.4, floor: true });
      coinsHolder = c.holder;
    }
    if (gltfs.lockkey) {
      const b = addHolder('lockkey', gltfs.lockkey, { scale: 0.0011, pos: [0.92, 0.0, 0.62], rotY: 0.7, floor: true });
      lockHolder = b.holder;
    }
    if (gltfs.skull) {
      const sk = addHolder('skull', gltfs.skull, { scale: 0.40, pos: [-0.78, 1.44, -0.22], rotY: 0.30 });
      skullHolder = sk.holder; skullHolder.visible = false;
    }
    if (gltfs.goldcoin) {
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
        goldMesh.count = 0;
        const zero = new T.Matrix4().makeScale(0, 0, 0);
        for (let i = 0; i < MAX_COINS; i++) goldMesh.setMatrixAt(i, zero);
        scene.add(goldMesh);
        coinState.mesh = goldMesh; coinState.zero = zero;
      }
      const gc = addHolder('goldcoin', gltfs.goldcoin, { scale: 0.34, pos: [0, -20, 0], rotY: 0.3 });
      gc.holder.visible = false;
    }
    if (gltfs.goldbar) {
      const gb2 = gltfs.goldbar.scene.clone(true);
      goldbarEscape = new T.Group(); goldbarEscape.add(gb2);
      gb2.updateMatrixWorld(true);
      const b = new T.Box3().setFromObject(gb2); const c = b.getCenter(new T.Vector3());
      gb2.position.sub(c);
      goldbarEscape.scale.setScalar(0.16); goldbarEscape.position.set(0.42, 0.1, -2.32); goldbarEscape.rotation.y = 0.5;
      goldbarEscape.visible = false; scene.add(goldbarEscape);
    }
    setWealth(0);
    applyQualityToScene();
    scene.updateMatrixWorld(true);
  }
  function applyLights() {
    const isGal = screen === 'gallery';
    const home = screen === 'home';
    spot.intensity = isGal ? 0 : (curseOn ? 13 : (home ? 34 : 29));
    hemi.intensity = isGal ? 0.20 : (curseOn ? 0.04 : (home ? 0.055 : 0.045));
    fillL.intensity = isGal ? 0 : (home ? 0.34 : 0.2);
    rimL.intensity = isGal ? 0 : 0.14;
    doorFill.intensity = isGal ? 0 : 0.12;
    atmL.intensity = isGal ? 0 : (qualityLevel === 2 ? 6.5 : 4.4);
    atmL2.intensity = isGal ? 0 : 0.8;
    slotL.intensity = isGal ? 0 : 2.6;
    posterLt.intensity = isGal ? 0 : 2.6;
    btnL.intensity = isGal ? 0 : (btnReady ? 2.0 : 0.9);
  }
  function applyQualityToScene() {
    const lv = qualityLevel;
    fillL.visible = lv === 0; rimL.visible = lv === 0;
    slotL.visible = true; atmL.visible = true; atmL2.visible = lv <= 1; doorFill.visible = true;
    if (envRT) { try { scene.environment = envRT.texture; } catch (_) {} }
    applyLights();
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
      c.x = 0.40 + (Math.random() * 2 - 1) * 0.62;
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
  let drawerOpen = 0;
  let hatchAmt = 0, hatchTarget = 0, diveT = -1, diveStart = 0;
  let lostSeen = false;
  let doorAmt = 0, doorTarget = 0;
  let leverT = -1;
  let t0 = performance.now(), lastT = t0;
  let raf = 0, disposed = false;
  const galleryHolder = new T.Group(); galleryHolder.position.y = 1.30; scene.add(galleryHolder);
  const galLights = new T.Group(); scene.add(galLights);
  {
    const gl1 = new T.PointLight(0xffe2b0, 26, 12, 1.6); gl1.position.set(1.6, 2.6, 2.4); galLights.add(gl1);
    const gl2 = new T.PointLight(0xff7a3a, 14, 12, 1.6); gl2.position.set(-2.0, 1.4, 1.2); galLights.add(gl2);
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
      if (phoneHolder) { phoneHolder.position.x = phoneHolder.userData.baseX != null ? phoneHolder.userData.baseX : phoneHolder.position.x; phoneHolder.rotation.z = 0; }
      if (phoneHolder && phoneHolder.userData.baseX == null) phoneHolder.userData.baseX = phoneHolder.position.x;
    } else {
      if (phoneHolder && phoneHolder.userData.baseX == null) phoneHolder.userData.baseX = phoneHolder.position.x;
      phoneL.color.setHex(TONE_LIGHT[ringTone] || TONE_LIGHT.normal);
    }
  }
  function stepPhone(dt) {
    if (!phoneHolder || !ringTone) return;
    ringT += dt;
    const cyc = ringT % 1.15;
    const on = cyc < 0.62 ? 1 : (cyc < 0.78 ? 0.25 : 0.05);
    const pulse = 0.55 + 0.45 * Math.sin(ringT * 46);
    phoneL.intensity = on * (5 + 10 * pulse);
    const j = on * 0.012;
    phoneHolder.position.x = (phoneHolder.userData.baseX || 0) + Math.sin(ringT * 61) * j;
    phoneHolder.rotation.z = Math.sin(ringT * 53) * 0.035 * on;
  }

  // ── curse (666) ────────────────────────────────────────────────────────────
  function curse(on) {
    curseOn = !!on; curseT = 0;
    if (skullHolder) skullHolder.visible = !!on;
    if (curseTotem) curseTotem.visible = !!on;
    curseL.intensity = on ? 6 : 0;
    hemi.color.setHex(on ? 0x7a3a3c : 0x4d5340);
    applyLights();
    if (on) spot.intensity = 13;
  }

  // ── game over (hatch) ──────────────────────────────────────────────────────
  function gameOver() {
    focusName = 'hatch';
    hatchTarget = 1; if (hatchShaft) hatchShaft.visible = true;
    hatchL.intensity = 1.2;
    diveT = -1; diveStart = 0;
    setTimeout(() => { diveStart = performance.now(); diveT = 0; }, 620);
  }
  function resetHatch() {
    hatchTarget = 0; hatchAmt = 0; diveT = -1; diveStart = 0;
    if (hatchShaft) hatchShaft.visible = false;
    hatchL.intensity = 0;
    if (hatchLid) { hatchLid.position.y = hatchLidBaseY; hatchLid.rotation.x = 0; hatchLid.visible = true; }
  }
  // ── escape (door) ──────────────────────────────────────────────────────────
  function escape() {
    focusName = 'ending';
    doorTarget = 1;
    if (doorGold) doorGold.visible = true;
    if (goldbarEscape) goldbarEscape.visible = true;
    goldL.intensity = 4.2;
  }
  function resetDoor() {
    doorTarget = 0; doorAmt = 0; goldL.intensity = 0;
    if (doorPivot) doorPivot.rotation.y = 0;
    if (doorGold) { doorGold.visible = false; doorGold.material.opacity = 0; }
    if (goldbarEscape) goldbarEscape.visible = false;
  }

  // ── red button ─────────────────────────────────────────────────────────────
  let btnHover = false;
  function pressButton() { btnPressT = performance.now(); }
  function setBtnHover(v) { btnHover = !!v; }
  function setButtonReady(on) {
    btnReady = !!on;
    if (!btnReady) {
      if (redButtonDome) redButtonDome.material.emissiveIntensity = 0.3;
      btnL.intensity = 0.9;
    }
  }
  function stepButton(now, t) {
    if (!redButtonDome) return;
    let y = redButtonBaseY;
    if (btnPressT >= 0) {
      const k = (now - btnPressT) / 260;
      if (k >= 1) btnPressT = -1;
      else y -= Math.sin(Math.min(1, k) * Math.PI) * 0.045;
    }
    redButtonDome.position.y = y;
    if (btnReady) {
      const pulse = 0.55 + 0.45 * Math.sin((t || 0) * 5.6);
      redButtonDome.material.emissiveIntensity = (btnHover ? 1.6 : 0.55 + 0.55 * pulse);
      btnL.intensity = (btnHover ? 3.0 : 1.5 + 0.9 * pulse);
    } else if (btnHover) {
      redButtonDome.material.emissiveIntensity = 0.9;
      btnL.intensity = 1.6;
    }
  }

  // ── gallery ────────────────────────────────────────────────────────────────
  function setGallery(id) {
    galleryId = id;
    if (galModel) { galleryHolder.remove(galModel); galModel = null; }
    const g = gltfs[id];
    if (!g) return false;
    if (id === 'goldcoin') {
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
    if (posterL) posterL.visible = !isGal; if (posterR) posterR.visible = !isGal;
    if (redButton) redButton.visible = !isGal;
    if (doorDark) doorDark.visible = !isGal;
    if (isGal) {
      if (hatchShaft) hatchShaft.visible = false;
      if (doorGold) { doorGold.visible = false; }
      if (hatchLid) hatchLid.visible = true;
    }
    applyLights();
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
    tex.generateMipmaps = false; tex.minFilter = T.NearestFilter; tex.magFilter = T.NearestFilter;
    reelsMesh.mesh.material.map = tex;
    reelsMesh.mesh.material.needsUpdate = true;
    reelsMesh = { mesh: reelsMesh.mesh, canvas: srcCanvas, tex, own: false };
    return true;
  }
  function markReelsDirty() { if (reelsMesh && !reelsMesh.own) reelsMesh.tex.needsUpdate = true; }
  function screenRefresh() {
    markReelsDirty();
    try { forceFrame = true; if (built) { updateCamera(0.0001, (performance.now() - t0) / 1000); renderer.render(scene, camera); } } catch (_) {}
    return true;
  }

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
  // UV raycast against the embedded slot screen → { u, v } or null
  function pickScreenUV(cx, cy) {
    if (screen !== 'room' || !slotScreenMesh || !slotScreenMesh.visible) return null;
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((cx - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((cy - rect.top) / rect.height) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObject(slotScreenMesh, false);
    if (!hits.length || !hits[0].uv) return null;
    return { u: +hits[0].uv.x.toFixed(4), v: +hits[0].uv.y.toFixed(4), d: +hits[0].distance.toFixed(3) };
  }
  // projected screen quad in CSS pixels (client coords of the canvas) → for DOM hit overlay
  function screenQuad() {
    if (!slotScreenMesh) return null;
    slotScreenMesh.updateWorldMatrix(true, false);
    const g = slotScreenMesh.geometry; g.computeBoundingBox();
    const bb = g.boundingBox;
    const rect = canvas.getBoundingClientRect();
    const out = [];
    for (const [x, y] of [[bb.min.x, bb.max.y], [bb.max.x, bb.max.y], [bb.max.x, bb.min.y], [bb.min.x, bb.min.y]]) {
      const v = new T.Vector3(x, y, 0).applyMatrix4(slotScreenMesh.matrixWorld).project(camera);
      out.push({ x: +(rect.left + (v.x + 1) / 2 * rect.width).toFixed(1), y: +(rect.top + (1 - v.y) / 2 * rect.height).toFixed(1) });
    }
    return out;
  }

  // ── camera loop ────────────────────────────────────────────────────────────
  const tmpP = new T.Vector3(), tmpT = new T.Vector3();
  function updateCamera(dt, t) {
    let p, tg, fov;
    if (screen === 'gallery') {
      p = tmpP.set(0.0, 1.32, 3.05); tg = tmpT.set(0.0, 1.30, 0.0); fov = 34;
    } else if (screen === 'home') {
      const ox = Math.sin(t * 0.11) * 0.38, oz = Math.sin(t * 0.19 + 0.6) * 0.14;
      p = tmpP.set(-0.12 + ox, 1.66 + Math.sin(t * 0.24) * 0.05, 2.50 + oz);
      tg = tmpT.set(-0.30 + Math.sin(t * 0.09) * 0.16, 1.28 + Math.sin(t * 0.16) * 0.03, -1.45); fov = 54;
    } else {
      const pr = PRESETS[focusName] || PRESETS.overview;
      p = tmpP.set(pr.p[0], pr.p[1], pr.p[2]); tg = tmpT.set(pr.t[0], pr.t[1], pr.t[2]); fov = pr.fov;
      p.x += Math.sin(t * 0.55) * 0.010; p.y += Math.sin(t * 0.7 + 1.2) * 0.007;
      if (curseOn) { const s = 0.022 * (1 - Math.min(1, curseT / 1.4) * 0.3); p.x += Math.sin(t * 52) * s; p.y += Math.cos(t * 47) * s; }
      if (leverT >= 0) { const k = Math.max(0, 1 - (performance.now() - leverT) / 420); p.y -= Math.sin(k * Math.PI) * 0.02; }
    }
    const asp = camera.aspect;
    if (screen !== 'gallery') {
      if (asp < 1.0) { fov = portraitFov(fov, asp); }
      else if (asp < 1.25) { fov *= 1.06; }
    } else if (asp < 1.0) { fov *= 1.25; }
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
  function simulate(dt, t, now) {
    curseT += dt;
    if (curseOn) curseL.intensity = 5.2 + Math.sin(t * 30) * 1.8 + Math.sin(t * 8.5) * 1.4;
    stepPhone(dt);
    stepDrawer(dt);
    stepCoins(dt);
    stepButton(now, t);
    if (ticketPlane && ticketT >= 0) {
      const k = (now - ticketT) / 700;
      if (k >= 1) { ticketT = -1; ticketPlane.visible = false; }
      else { ticketPlane.visible = true; ticketPlane.position.y = 1.30 - Math.min(1, k * 2.2) * 0.12 + Math.sin(Math.min(1, k) * Math.PI) * 0.02; ticketPlane.position.z = 0.50 + Math.min(1, k * 1.6) * 0.10; }
    }
    if (hatchLid && Math.abs(hatchTarget - hatchAmt) > 0.001) {
      hatchAmt += Math.sign(hatchTarget - hatchAmt) * Math.min(Math.abs(hatchTarget - hatchAmt), dt * 1.5);
      const e = easeOut(hatchAmt);
      // v2.1: heavy iron lid drops away into the dark shaft (no hinge clipping)
      hatchLid.position.y = hatchLidBaseY - e * 2.5;
      hatchLid.rotation.x = -0.32 * e;
      hatchLid.visible = hatchAmt < 0.72;
    }
    if (doorPivot && Math.abs(doorTarget - doorAmt) > 0.001) {
      doorAmt += Math.sign(doorTarget - doorAmt) * Math.min(Math.abs(doorTarget - doorAmt), dt * 0.85);
      doorPivot.rotation.y = -1.9 * easeOut(doorAmt);
      doorL.intensity = 30 * easeOut(doorAmt);
    } else if (doorL) {
      doorL.intensity = 30 * easeOut(doorAmt) + (doorAmt > 0 ? Math.sin(t * 3) * 2 : 0);
    }
    if (doorGold) {
      const o = easeOut(Math.max(0, Math.min(1, doorAmt)));
      if (o > 0.01) { doorGold.visible = true; doorGold.material.opacity = Math.min(0.86, o * 1.0); }
      else if (doorTarget <= 0.001) { doorGold.visible = false; doorGold.material.opacity = 0; }
    }
    if (screen === 'gallery') {
      galleryHolder.rotation.y += dt * 0.45;
      galleryHolder.position.y = 1.30 + Math.sin(t * 0.9) * 0.03;
    }
    if (slotHolder && leverT >= 0) {
      const k = (performance.now() - leverT) / 420;
      if (k >= 1) { slotHolder.rotation.x = 0; slotHolder.position.z = SLOT_POS[2]; leverT = -1; }
      else { slotHolder.rotation.x = -Math.sin(k * Math.PI) * 0.035; slotHolder.position.z = SLOT_POS[2] - Math.sin(k * Math.PI) * 0.02; }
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
    // 컨텍스트 손실 → 복구 감지 (이벤트 순서와 무관하게): 캔버스 텍스처 재생성
    try {
      const glc = renderer.getContext();
      const isLost = glc.isContextLost();
      if (isLost) { if (!lostSeen) lostSeen = true; }
      else if (lostSeen) {
        lostSeen = false; ctxLostNow = false;
        refreshCanvasTextures();
        setTimeout(() => { try { refreshCanvasTextures(); forceFrame = true; } catch (_) {} }, 420);
      }
    } catch (_) {}
    if (document.hidden) { raf = requestAnimationFrame(loop); return; }

    const hvT = (focusName === 'hatch' || diveT >= 0) && screen === 'room' ? (diveT >= 0 ? 3.2 : 1.6) : 0;
    hatchViewL.intensity += (hvT - hatchViewL.intensity) * Math.min(1, dt * 6);
    const diveLock = simulate(dt, t, now);
    if (diveLock) {
      renderer.render(scene, camera); lastRender = now; renderCount++;
      raf = requestAnimationFrame(loop); return;
    }
    if (reelsMesh && !reelsMesh.own && reelsSpinActive) markReelsDirty();

    const camMoving = cam.p.distanceToSquared(camGoalPos(t)) > 4e-4 || Math.abs(camera.fov - cam.fov) > 0.12;
    let drawerMoving = false;
    for (const st of drawerParts) if (Math.abs(drawerOpen - st.cur) >= 0.002) { drawerMoving = true; break; }
    const animating = camMoving || curseOn || !!ringTone || Math.abs(hatchTarget - hatchAmt) > 0.001 || Math.abs(doorTarget - doorAmt) > 0.001
      || drawerMoving || coinState.running || leverT >= 0 || btnPressT >= 0 || screen === 'gallery' || (screen === 'home' && !idleThrottle)
      || (reelsMesh && !reelsMesh.own && reelsSpinActive) || posterL && posterL.userData.tex.needsUpdate;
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
    attachReelsCanvas, markReelsDirty, screenRefresh,
    updatePosters, updateAtm, pressButton, setButtonReady, setBtnHover, setLed, drawLed,
    refreshTextures() { try { refreshCanvasTextures(); } catch (_) {} forceFrame = true; return true; },
    ticketPop() { ticketT = performance.now(); },
    pickScreenUV, screenQuad,
    leverPull() { leverT = performance.now(); },
    burstCoins, stopCoins() { for (const c of coinState.coins) if (c) c.active = false; coinState.running = false; },
    coinsActive: () => coinState.running,
    setPhone, curse, gameOver, resetHatch, escape, resetDoor,
    dbgHatch(v = 1) { focusName = 'hatch'; hatchTarget = v; hatchAmt = v > 0 ? 1 : 0; if (hatchShaft) hatchShaft.visible = v > 0; hatchL.intensity = v > 0 ? 1.1 : 0; diveT = -1; diveStart = 0; if (hatchLid) { const e = v > 0 ? 1 : 0; hatchLid.position.y = hatchLidBaseY - e * 2.5; hatchLid.rotation.x = -0.32 * e; hatchLid.visible = e < 0.72; } forceFrame = true; return hatchAmt; },
    setWealth, setDrawer, setGallery,
    pickAt, hoverAt,
    bumpAtm() { if (atmHolder) { atmHolder.userData.bump = performance.now(); } },
    state: () => ({ screen, focus: focusName, galleryId, curseOn, hatch: hatchAmt, door: doorAmt, drawer: drawerOpen, wealth, ring: ringTone, loaded: loaded.length, btnReady }),
    setDprCap(v) { dprCap = Math.max(0.5, Math.min(2, Number(v) || 2)); resize(); },
    setQuality(lv) { applyQuality(lv); },
    jumpTo(name) {
      if (name) { if (PRESETS[name]) focusName = name; else if (name === 'home') { screen = 'home'; focusName = 'home'; } }
      if (screen === 'gallery') { cam.p.set(0, 1.32, 3.05); cam.t.set(0, 1.30, 0); cam.fov = 34; }
      else if (screen === 'home') { cam.p.set(-0.12, 1.66, 2.50); cam.t.set(-0.30, 1.28, -1.45); cam.fov = 54; }
      else { const pr = PRESETS[focusName] || PRESETS.overview; cam.p.set(pr.p[0], pr.p[1], pr.p[2]); cam.t.set(pr.t[0], pr.t[1], pr.t[2]); cam.fov = pr.fov; }
      camera.position.copy(cam.p); camera.lookAt(cam.t);
      const asp = camera.aspect; let f = cam.fov;
      if (screen !== 'gallery') { if (asp < 1.0) f = portraitFov(f, asp); else if (asp < 1.25) f *= 1.06; } else if (asp < 1.0) f *= 1.25;
      camera.fov = f; camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      return { p: cam.p.toArray().map((v) => +v.toFixed(2)), fov: +camera.fov.toFixed(1) };
    },
    pump(n = 8, dtSec = 0.06) {
      const now = performance.now();
      for (let i = 0; i < n; i++) {
        const t = (now - t0) / 1000 + i * dtSec;
        hatchViewL.intensity += (((focusName === 'hatch' || diveT >= 0) && screen === 'room' ? 1.6 : 0) - hatchViewL.intensity) * Math.min(1, dtSec * 6);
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
    dbgProject(x, y, z) { const v = new T.Vector3(x, y, z).project(camera); const rect = canvas.getBoundingClientRect(); return [Math.round(rect.left + (v.x + 1) / 2 * rect.width), Math.round(rect.top + (1 - v.y) / 2 * rect.height), +v.z.toFixed(3)]; },
    dbgPoster() { const f = (m) => m ? { vis: m.visible, pos: m.position.toArray().map((v) => +v.toFixed(2)), size: [m.geometry.parameters.width, m.geometry.parameters.height], mapok: !!(m.material && m.material.map), img: m.material.map && m.material.map.image ? [m.material.map.image.width, m.material.map.image.height] : null, col: m.material.color ? m.material.color.getHexString() : null, op: m.material.opacity, transparent: m.material.transparent } : null; return { L: f(posterL), R: f(posterR), cornersL: [this.dbgProject(-1.61, 2.08, -2.966), this.dbgProject(-1.11, 1.44, -2.966)], cornersR: [this.dbgProject(1.42, 2.30, -2.966), this.dbgProject(2.14, 1.38, -2.966)] }; },
    dbgHideFrames(v) { for (const o of [docScreen, atmSign, bonusBox, ticketBox]) if (o && o.frame) o.frame.visible = !v; return true; },
    dbgAtm() { const f = (o) => o ? { url: o.c.toDataURL(), w: o.c.width, h: o.c.height, vis: o.mesh.visible, wp: o.mesh.getWorldPosition(new T.Vector3()).toArray().map((x) => +x.toFixed(3)), mapok: o.mesh.material.map === o.tex, ver: o.tex.version } : null; return { doc: f(docScreen), sign: f(atmSign), sig: atmSig.slice(0, 120) }; },
    dbgLed: () => (ledCanvas ? { url: ledCanvas.toDataURL(), w: ledCanvas.width, h: ledCanvas.height, v: ledValue, t: ledTone, vis: ledMesh && ledMesh.visible, wp: ledMesh && ledMesh.getWorldPosition(new T.Vector3()).toArray().map((x) => +x.toFixed(3)), wsize: ledMesh && (() => { ledMesh.geometry.computeBoundingBox(); const b = ledMesh.geometry.boundingBox; const ws = ledMesh.getWorldScale(new T.Vector3()); return [(b.max.x - b.min.x) * ws.x, (b.max.y - b.min.y) * ws.y].map((x) => +x.toFixed(3)); })(), mapok: !!(ledMesh && ledMesh.material && ledMesh.material.map === ledTex), texNeeds: ledTex && ledTex.version } : null),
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
      return { pts, ws: ws.toArray().map((v) => +v.toFixed(3)), geo: [bb.max.x - bb.min.x, bb.max.y - bb.min.y].map((v) => +v.toFixed(4)), pos: m.position.toArray().map((v) => +v.toFixed(3)), parentScale: m.parent ? m.parent.scale.toArray().map((v) => +v.toFixed(2)) : null, camPos: camera.position.toArray().map((v) => +v.toFixed(2)), camFov: camera.fov };
    },
    // v2.1 measurement helpers (QA): world boxes for slot window/screen, drawer top & props, hatch shaft
    dbgLayout() {
      const wb = (o) => { const b = new T.Box3().setFromObject(o); return { min: b.min.toArray().map((v) => +v.toFixed(4)), max: b.max.toArray().map((v) => +v.toFixed(4)) }; };
      const out = {};
      if (slotScreenMesh) {
        out.screen = wb(slotScreenMesh);
        const ws = slotScreenMesh.getWorldScale(new T.Vector3());
        const g = slotScreenMesh.geometry; g.computeBoundingBox();
        out.screenWorldSize = [((g.boundingBox.max.x - g.boundingBox.min.x) * ws.x), ((g.boundingBox.max.y - g.boundingBox.min.y) * ws.y)].map((v) => +v.toFixed(4));
        out.slot = slotHolder ? wb(slotHolder) : null;
        if (slotHolder) {
          const sb = new T.Box3().setFromObject(slotHolder);
          const rb = new T.Box3().setFromObject(slotScreenMesh);
          out.screenInsideBody = rb.min.x >= sb.min.x - 1e-4 && rb.max.x <= sb.max.x + 1e-4 && rb.min.y >= sb.min.y - 1e-4 && rb.max.y <= sb.max.y + 1e-4;
          out.arcadeBox = wb(slotHolder);
          if (slotBezel) out.bezel = slotBezel.map((b) => wb(b));
        }
      }
      if (docScreen) out.atmScreen = wb(docScreen.mesh);
      if (atmSign) out.atmSign = wb(atmSign.mesh);
      if (bonusBox) out.bonusBox = wb(bonusBox.mesh);
      if (ticketBox) out.ticketBox = wb(ticketBox.mesh);
      if (redButtonDome) out.dome = wb(redButtonDome);
      if (redButtonDome) out.domeCenter = redButtonDome.getWorldPosition(new T.Vector3()).toArray().map((v) => +v.toFixed(4));
      out.drawerTopY = +drawerTopY.toFixed(4);
      const props = {};
      for (const id of ['phone', 'bell', 'goldbar', 'horseshoe', 'dice', 'skey', 'diamond', 'cthulhu']) {
        if (H[id]) {
          const bb = new T.Box3().setFromObject(H[id]);
          props[id] = { minY: +bb.min.y.toFixed(4), gap: +(bb.min.y - drawerTopY).toFixed(4), box: wb(H[id]) };
        }
      }
      out.props = props;
      if (hatchShaft) { out.hatchShaft = wb(hatchShaft); out.hatchInner = hatchInner; out.hatchLid = hatchLid ? wb(hatchLid) : null; }
      if (doorDark) out.doorDark = wb(doorDark);
      if (posterL) out.posterL = wb(posterL);
      if (posterR) out.posterR = wb(posterR);
      if (redButton) out.redButton = wb(redButton);
      return out;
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
