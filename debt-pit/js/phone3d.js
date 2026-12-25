// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v1.0 — secret phone 3D viewer
// "Vintage Telephone" by mvrc.art (Maxim Mavrichev) — Sketchfab · CC BY 4.0
//   https://sketchfab.com/3d-models/vintage-telephone-5b5d2f1ece3745279f2129fff13933d5
// Loaded lazily only when the phone-call modal opens (three.js is a dynamic import).
// ─────────────────────────────────────────────────────────────────────────────

let THREE = null;
let GLTFLoaderCtor = null;
let modelPromise = null;
let modelTemplate = null;

const TONE = {
  normal: { env: ['#1a120c', '#7a4a1c', '#ffb45a', '#2a1608', '#0a0705'], key: 0xffb45a, keyI: 2.6, rim: 0xff5a2a, rimI: 1.6, amb: 0x3a2c20, emissive: 0x000000, emissiveI: 0, bg: 'rgba(255,150,60,.16)' },
  red: { env: ['#150404', '#7a0c12', '#ff2a3a', '#3a0608', '#0a0202'], key: 0xff3345, keyI: 3.4, rim: 0xff1a2a, rimI: 2.6, amb: 0x3a1012, emissive: 0x330006, emissiveI: 0.55, bg: 'rgba(255,40,60,.26)' },
  white: { env: ['#1a160c', '#8a7638', '#fff2c0', '#4a401c', '#0b0a05'], key: 0xfff2c8, keyI: 3.6, rim: 0xffe9a0, rimI: 2.4, amb: 0x4a4230, emissive: 0x221a08, emissiveI: 0.35, bg: 'rgba(255,240,180,.26)' },
};

async function ensureThree() {
  if (!THREE) THREE = await import('../assets/vendor/three.module.js');
  if (!GLTFLoaderCtor) { const m = await import('../assets/vendor/GLTFLoader.js'); GLTFLoaderCtor = m.GLTFLoader || m.default; }
  return THREE;
}

async function getModel() {
  const T = await ensureThree();
  if (!modelPromise) {
    modelPromise = new Promise((resolve, reject) => {
      const loader = new GLTFLoaderCtor();
      loader.load('./assets/3d/vintage_telephone.glb', (gltf) => {
        try {
          const root = gltf.scene || gltf.scenes[0];
          root.updateMatrixWorld(true);
          const box = new T.Box3().setFromObject(root);
          const size = box.getSize(new T.Vector3());
          const center = box.getCenter(new T.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z) || 1;
          const holder = new T.Group();
          root.position.sub(center);
          holder.add(root);
          holder.scale.setScalar(1 / maxDim);
          root.traverse((o) => {
            if (o.isMesh) {
              o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false;
              const mats = Array.isArray(o.material) ? o.material : [o.material];
              for (const m of mats) {
                if (!m) continue;
                m.side = T.DoubleSide;
                if (m.isMeshStandardMaterial) {
                  m.metalness = Math.min(1, (m.metalness != null ? m.metalness : 0.6) * 0.9);
                  m.roughness = Math.min(1, Math.max(0.22, (m.roughness != null ? m.roughness : 0.5) * 0.9));
                  m.envMapIntensity = 1.25;
                }
              }
            }
          });
          modelTemplate = { holder, size, box };
          resolve(modelTemplate);
        } catch (e) { reject(e); }
      }, undefined, (e) => reject(e));
    }).catch((e) => { modelPromise = null; throw e; });
  }
  return modelPromise;
}

function makeEnv(renderer, toneName) {
  const T = THREE;
  const cfg = TONE[toneName] || TONE.normal;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, cfg.env[4]);
  grad.addColorStop(0.34, cfg.env[0]);
  grad.addColorStop(0.5, cfg.env[1]);
  grad.addColorStop(0.56, cfg.env[2]);
  grad.addColorStop(0.66, cfg.env[3]);
  grad.addColorStop(1, cfg.env[4]);
  g.fillStyle = grad; g.fillRect(0, 0, 256, 128);
  // warm hot spots so the metal picks up highlights
  const rg = g.createRadialGradient(70, 48, 2, 70, 48, 60);
  rg.addColorStop(0, 'rgba(255,255,255,.95)'); rg.addColorStop(0.35, cfg.env[2]); rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 256, 128);
  const rg2 = g.createRadialGradient(200, 60, 2, 200, 60, 46);
  rg2.addColorStop(0, cfg.env[2]); rg2.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg2; g.fillRect(0, 0, 256, 128);
  const tex = new T.CanvasTexture(c);
  tex.mapping = T.EquirectangularReflectionMapping;
  tex.colorSpace = T.SRGBColorSpace;
  const pmrem = new T.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(tex);
  tex.dispose();
  pmrem.dispose();
  return rt;
}

/**
 * Mount the vintage telephone into `canvas`. Returns a controller or null when WebGL fails.
 */
export async function mountPhone3D(canvas, toneName = 'normal') {
  let T;
  try { T = await ensureThree(); } catch (_) { return null; }
  let template;
  try { template = await getModel(); } catch (_) { return null; }
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch (_) { return null; }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  let dpr = Math.min(2, window.devicePixelRatio || 1);
  renderer.setPixelRatio(dpr);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(30, 1, 0.01, 20);
  camera.position.set(0, 0.08, 2.55);
  camera.lookAt(0, -0.02, 0);

  const group = new T.Group();
  const model = template.holder.clone(true);
  // the material is shared across clones on purpose — one cached instance stays alive for re-opens
  group.add(model);
  // normalize facing — tuned so the dial faces the camera at ~3/4
  group.rotation.set(0.06, -0.55, 0);
  scene.add(group);

  const key = new T.DirectionalLight(0xffb45a, 2.6); key.position.set(1.6, 2.2, 2.4); scene.add(key);
  const rim = new T.DirectionalLight(0xff5a2a, 1.6); rim.position.set(-2.0, 0.6, -1.4); scene.add(rim);
  const fill = new T.DirectionalLight(0x8fa4c8, 0.55); fill.position.set(-1.2, -1.4, 1.6); scene.add(fill);
  const amb = new T.HemisphereLight(0x6a5a48, 0x120c08, 0.85); scene.add(amb);

  let envRT = null;
  let tone = toneName;
  function applyTone(t) {
    tone = TONE[t] ? t : 'normal';
    const cfg = TONE[tone];
    key.color.setHex(cfg.key); key.intensity = cfg.keyI;
    rim.color.setHex(cfg.rim); rim.intensity = cfg.rimI;
    amb.color.setHex(cfg.amb);
    try {
      if (envRT) { envRT.dispose(); envRT = null; }
      envRT = makeEnv(renderer, tone);
      scene.environment = envRT.texture;
      // emissive tint on the shared material (restored to normal on dispose)
      model.traverse((o) => {
        if (o.isMesh && o.material && o.material.isMeshStandardMaterial) {
          o.material.emissive.setHex(cfg.emissive);
          o.material.emissiveIntensity = cfg.emissiveI;
        }
      });
    } catch (_) {}
    try { renderer.setClearColor(0x000000, 0); } catch (_) {}
  }
  applyTone(tone);

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr);
    renderer.setSize(Math.round(rect.width), Math.round(rect.height), false);
    camera.aspect = rect.width / rect.height;
    camera.updateProjectionMatrix();
  }
  resize();
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(resize); ro.observe(canvas); }

  let raf = 0;
  let disposed = false;
  const t0 = performance.now();
  let last = t0;
  const loop = (now) => {
    if (disposed) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!document.hidden) {
      const t = (now - t0) / 1000;
      // slow turntable + gentle ringing wobble for the first 1.3s
      const wobble = t < 1.3 ? Math.sin(t * 42) * 0.07 * (1 - t / 1.3) : 0;
      group.rotation.y = -0.55 + Math.sin(t * 0.55) * 0.42 + wobble;
      group.rotation.x = 0.06 + Math.sin(t * 0.9) * 0.035;
      group.position.y = Math.sin(t * 1.1) * 0.015;
      renderer.render(scene, camera);
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return {
    setTone(t) { try { applyTone(t); } catch (_) {} },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      try { ro && ro.disconnect(); } catch (_) {}
      try { if (envRT) envRT.dispose(); } catch (_) {}
      try { model.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial) { o.material.emissive.setHex(0x000000); o.material.emissiveIntensity = 0; } }); } catch (_) {}
      try { scene.environment = null; } catch (_) {}
      try { renderer.dispose(); } catch (_) {}
      try { if (renderer.forceContextLoss) renderer.forceContextLoss(); } catch (_) {}
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Interest / debt-payment ATM 3D viewer
// "game ready dystopian gritty cash machine" by BatOnDrugs — Sketchfab · CC BY 4.0
//   https://sketchfab.com/3d-models/game-ready-dystopian-gritty-cash-machine-5c16f0a06c0b43e09435186c65dc227f
// ─────────────────────────────────────────────────────────────────────────────

let atmPromise = null;

const ATM_TONE = { env: ['#06100c', '#1e6a45', '#5cffb0', '#12301f', '#030605'], key: 0xa8ffd6, keyI: 2.7, rim: 0xff9d3c, rimI: 2.0, amb: 0x20382b };

async function getAtmModel() {
  const T = await ensureThree();
  if (!atmPromise) {
    atmPromise = new Promise((resolve, reject) => {
      const loader = new GLTFLoaderCtor();
      loader.load('./assets/3d/dystopian_atm.glb', (gltf) => {
        try {
          const root = gltf.scene || gltf.scenes[0];
          root.updateMatrixWorld(true);
          const box = new T.Box3().setFromObject(root);
          const size = box.getSize(new T.Vector3());
          const center = box.getCenter(new T.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z) || 1;
          const holder = new T.Group();
          root.position.sub(center);
          holder.add(root);
          holder.scale.setScalar(1 / maxDim);
          root.traverse((o) => {
            if (o.isMesh) {
              o.frustumCulled = false;
              const wasArr = Array.isArray(o.material);
              const mats = (wasArr ? o.material : [o.material]).map((m) => {
                if (!m) return m;
                // glass panes: swap physical transmission glass for a cheap translucent standard material
                // (transmission passes break on software WebGL and cost a full extra render target)
                if (/glass/i.test(m.name || '') || m.transmission > 0) {
                  return new T.MeshStandardMaterial({ color: 0xa8e6d0, transparent: true, opacity: 0.18, roughness: 0.06, metalness: 0.3, depthWrite: false, side: T.DoubleSide });
                }
                if (m.isMeshPhysicalMaterial) { m.transmission = 0; m.thickness = 0; }
                if (m.isMeshStandardMaterial) {
                  m.envMapIntensity = 1.4;
                  // glowing green CRT screens
                  if (/screen/i.test(m.name || '')) {
                    m.emissive = new T.Color(0x6dffb0);
                    m.emissiveIntensity = 1.2;
                    m.toneMapped = true;
                  }
                }
                return m;
              });
              o.material = wasArr ? mats : mats[0];
              o.renderOrder = /glass/i.test((mats[0] && mats[0].name) || '') ? 2 : 0;
            }
          });
          resolve({ holder, size });
        } catch (e) { reject(e); }
      }, undefined, (e) => reject(e));
    }).catch((e) => { atmPromise = null; throw e; });
  }
  return atmPromise;
}

function makeAtmEnv(renderer) {
  const T = THREE;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, ATM_TONE.env[4]); grad.addColorStop(0.32, ATM_TONE.env[0]);
  grad.addColorStop(0.5, ATM_TONE.env[1]); grad.addColorStop(0.55, ATM_TONE.env[2]);
  grad.addColorStop(0.66, ATM_TONE.env[3]); grad.addColorStop(1, ATM_TONE.env[4]);
  g.fillStyle = grad; g.fillRect(0, 0, 256, 128);
  const rg = g.createRadialGradient(80, 46, 2, 80, 46, 58);
  rg.addColorStop(0, 'rgba(200,255,230,.95)'); rg.addColorStop(0.4, 'rgba(92,255,176,.75)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 256, 128);
  const rg2 = g.createRadialGradient(205, 62, 2, 205, 62, 44);
  rg2.addColorStop(0, 'rgba(255,170,70,.85)'); rg2.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg2; g.fillRect(0, 0, 256, 128);
  const tex = new T.CanvasTexture(c);
  tex.mapping = T.EquirectangularReflectionMapping;
  tex.colorSpace = T.SRGBColorSpace;
  const pmrem = new T.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(tex);
  tex.dispose(); pmrem.dispose();
  return rt;
}

export async function mountAtm3D(canvas) {
  let T;
  try { T = await ensureThree(); } catch (_) { return null; }
  let template;
  try { template = await getAtmModel(); } catch (_) { return null; }
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch (_) { return null; }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(30, 1, 0.01, 20);
  camera.position.set(0, 0.05, 2.2);
  camera.lookAt(0, -0.02, 0);

  const group = new T.Group();
  const model = template.holder.clone(true);
  group.add(model);
  group.rotation.set(0.04, -0.5, 0);
  scene.add(group);

  const key = new T.DirectionalLight(ATM_TONE.key, ATM_TONE.keyI); key.position.set(1.5, 1.9, 2.4); scene.add(key);
  const rim = new T.DirectionalLight(ATM_TONE.rim, ATM_TONE.rimI); rim.position.set(-2.0, 0.8, -1.2); scene.add(rim);
  const fill = new T.DirectionalLight(0x7fa8ff, 0.5); fill.position.set(-1.1, -1.2, 1.6); scene.add(fill);
  const screenLight = new T.PointLight(0x6dffb0, 1.6, 3.2, 2); screenLight.position.set(0, 0.1, 0.75); scene.add(screenLight);
  const amb = new T.HemisphereLight(0x5a8070, 0x0a0f0c, 0.85); scene.add(amb);

  let envRT = null;
  try {
    envRT = makeAtmEnv(renderer);
    scene.environment = envRT.texture;
  } catch (_) {}

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(Math.round(rect.width), Math.round(rect.height), false);
    camera.aspect = rect.width / rect.height;
    camera.updateProjectionMatrix();
  }
  resize();
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(resize); ro.observe(canvas); }

  let raf = 0; let disposed = false; let last = performance.now(); const t0 = last;
  const loop = (now) => {
    if (disposed) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!document.hidden) {
      const t = (now - t0) / 1000;
      group.rotation.y = -0.5 + Math.sin(t * 0.45) * 0.34;
      group.rotation.x = 0.04 + Math.sin(t * 0.8) * 0.03;
      group.position.y = Math.sin(t * 1.0) * 0.012;
      screenLight.intensity = 1.35 + Math.sin(t * 7.3) * 0.18 + (Math.random() < 0.03 ? -0.5 : 0);
      key.intensity = ATM_TONE.keyI + Math.sin(t * 1.3) * 0.15;
      renderer.render(scene, camera);
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return {
    bump() { try { screenLight.intensity = 3.2; } catch (_) {} },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      try { ro && ro.disconnect(); } catch (_) {}
      try { if (envRT) envRT.dispose(); } catch (_) {}
      try { scene.environment = null; } catch (_) {}
      try { renderer.dispose(); } catch (_) {}
      try { if (renderer.forceContextLoss) renderer.forceContextLoss(); } catch (_) {}
    },
  };
}
