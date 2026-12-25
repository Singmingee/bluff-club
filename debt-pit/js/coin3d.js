// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v1.0 — 3D gold coin fountain (InstancedMesh)
// "CC0 - Gold Coin Blank" by plaggy — Sketchfab · CC BY 4.0
//   https://sketchfab.com/3d-models/cc0-gold-coin-blank-79453f714c0e46ce98fdb4f145e06462
// Lazy three.js · single InstancedMesh · rAF only while coins are in the air.
// ─────────────────────────────────────────────────────────────────────────────

const MAX_COINS = 120;
let THREE = null;
let GLTFLoaderCtor = null;
let fx = null;       // active renderer state
let initPromise = null;
let coinGeo = null;
let coinMat = null;

// release the WebGL context once the coins have landed (keeps the device at ≤1 live context)
function teardownCoinFx() {
  if (!fx) return;
  const c = fx.canvas;
  try { cancelAnimationFrame(fx.raf); } catch (_) {}
  try { if (fx.ro) fx.ro.disconnect(); } catch (_) {}
  try { if (fx.envRT) fx.envRT.dispose(); } catch (_) {}
  try { fx.scene.environment = null; } catch (_) {}
  try { fx.renderer.dispose(); } catch (_) {}
  try { if (fx.renderer.forceContextLoss) fx.renderer.forceContextLoss(); } catch (_) {}
  try { const fresh = c.cloneNode(false); c.replaceWith(fresh); } catch (_) {}
  fx = null;
}

async function ensureThree() {
  if (!THREE) THREE = await import('../assets/vendor/three.module.js');
  if (!GLTFLoaderCtor) { const m = await import('../assets/vendor/GLTFLoader.js'); GLTFLoaderCtor = m.GLTFLoader || m.default; }
  return THREE;
}

function makeGoldEnv(renderer) {
  const T = THREE;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#0a0703'); grad.addColorStop(0.35, '#3a2608'); grad.addColorStop(0.5, '#ffcf6a');
  grad.addColorStop(0.58, '#8a5a14'); grad.addColorStop(1, '#080502');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 128);
  for (const [x, y, r, col] of [[64, 44, 56, 'rgba(255,246,200,.95)'], [196, 58, 44, 'rgba(255,180,70,.8)'], [140, 30, 30, 'rgba(255,255,255,.8)']]) {
    const rg = g.createRadialGradient(x, y, 1, x, y, r);
    rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 256, 128);
  }
  const tex = new T.CanvasTexture(c);
  tex.mapping = T.EquirectangularReflectionMapping;
  tex.colorSpace = T.SRGBColorSpace;
  const pmrem = new T.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(tex);
  tex.dispose(); pmrem.dispose();
  return rt;
}

async function loadCoin() {
  const T = await ensureThree();
  if (coinGeo && coinMat) return;
  const loader = new GLTFLoaderCtor();
  const gltf = await loader.loadAsync('./assets/3d/gold_coin.glb');
  const root = gltf.scene || gltf.scenes[0];
  root.updateMatrixWorld(true);
  let srcMesh = null;
  root.traverse((o) => { if (o.isMesh && !srcMesh) srcMesh = o; });
  if (!srcMesh) throw new Error('no coin mesh');
  // normalize: center + orient the flat face toward +Z + diameter 1
  const box = new T.Box3().setFromObject(srcMesh);
  const size = box.getSize(new T.Vector3());
  const center = box.getCenter(new T.Vector3());
  const geo = srcMesh.geometry.clone();
  geo.translate(-center.x, -center.y, -center.z);
  const orient = new T.Matrix4();
  if (size.y <= size.x && size.y <= size.z) orient.makeRotationX(Math.PI / 2);      // thickness along Y → stand upright facing Z
  else if (size.x <= size.y && size.x <= size.z) orient.makeRotationY(Math.PI / 2);  // thickness along X → face Z
  geo.applyMatrix4(orient);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const dia = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y) || 1;
  geo.scale(1 / dia, 1 / dia, 1 / dia);
  geo.computeVertexNormals();
  const srcMat = Array.isArray(srcMesh.material) ? srcMesh.material[0] : srcMesh.material;
  const mat = new T.MeshStandardMaterial({
    map: srcMat && srcMat.map ? srcMat.map : null,
    color: new T.Color(0xffdf8a),
    metalness: 0.6,
    roughness: 0.32,
    emissive: new T.Color(0xe0a020),
    emissiveIntensity: 0.7,
    side: T.DoubleSide,
  });
  coinGeo = geo; coinMat = mat;
}

async function initFx(canvas) {
  if (fx && fx.canvas === canvas) return fx;
  const T = await ensureThree();
  await loadCoin();
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(34, 1, 0.1, 30);
  camera.position.set(0, 0, 6);
  camera.lookAt(0, 0, 0);

  const mesh = new T.InstancedMesh(coinGeo, coinMat, MAX_COINS);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const dummy = new T.Object3D();
  const zero = new T.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MAX_COINS; i++) mesh.setMatrixAt(i, zero);
  mesh.instanceMatrix.needsUpdate = true;

  const key = new T.DirectionalLight(0xfff1c0, 3.6); key.position.set(1.8, 2.6, 4.2); scene.add(key);
  const warm = new T.DirectionalLight(0xffb04a, 2.6); warm.position.set(-2.4, 0.6, 2.4); scene.add(warm);
  const amb = new T.HemisphereLight(0xfff0c0, 0x4a3008, 1.1); scene.add(amb);
  // (no PMREM environment map — keeps the first coin burst instant even on software WebGL)

  fx = {
    canvas, renderer, scene, camera, mesh, dummy, zero,
    coins: [], raf: 0, last: 0, halfH: 1.8, halfW: 3.0, running: false,
    resize() {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(Math.round(rect.width), Math.round(rect.height), false);
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      const dist = camera.position.z;
      fx.halfH = Math.tan((camera.fov * Math.PI / 180) / 2) * dist;
      fx.halfW = fx.halfH * camera.aspect;
    },
  };
  fx.resize();
  if (typeof ResizeObserver !== 'undefined') {
    fx.ro = new ResizeObserver(() => { try { fx.resize(); } catch (_) {} });
    fx.ro.observe(canvas);
  }
  return fx;
}

function loop(now) {
  if (!fx) return;
  const dt = Math.min(0.05, (now - fx.last) / 1000 || 0.016);
  fx.last = now;
  if (!document.hidden) {
    let alive = 0;
    const { dummy, halfH } = fx;
    for (let i = 0; i < fx.coins.length; i++) {
      const c = fx.coins[i];
      if (!c.active) continue;
      c.life += dt;
      c.vy += c.g * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      c.rx += c.sx * dt; c.ry += c.sy * dt; c.rz += c.sz * dt;
      if (c.life >= c.max || c.y < -halfH - 0.9) { c.active = false; fx.mesh.setMatrixAt(i, fx.zero); continue; }
      const p = c.life / c.max;
      const fade = p > 0.82 ? Math.max(0, 1 - (p - 0.82) / 0.18) : 1;
      const s = c.size * fade;
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(c.rx, c.ry, c.rz);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      fx.mesh.setMatrixAt(i, dummy.matrix);
      alive += 1;
    }
    fx.mesh.instanceMatrix.needsUpdate = true;
    fx.renderer.render(fx.scene, fx.camera);
    if (!alive) {
      fx.running = false;
      cancelAnimationFrame(fx.raf);
      fx.raf = 0;
      return;
    }
  }
  fx.raf = requestAnimationFrame(loop);
}

/**
 * Spawn a fountain of 3D gold coins over the reel window.
 * Returns true when the burst started.
 */
export async function burstCoins(canvas, opts = {}) {
  try {
    if (!canvas) return false;
    if (!fx || fx.canvas !== canvas || fx.canvas.width === 0) {
      const p = initFx(canvas);
      initPromise = p;
      await p;
    }
    if (!fx || fx.canvas !== canvas) return false;
    fx.resize();
    const { count = 60, power = 1 } = opts;
    const halfW = fx.halfW, halfH = fx.halfH;
    const slotScale = 0.21;
    let spawned = 0;
    for (let i = 0; i < MAX_COINS && spawned < count; i++) {
      let c = fx.coins[i];
      if (!c) { c = { active: false }; fx.coins[i] = c; }
      if (c.active) continue;
      spawned += 1;
      const fromSide = Math.random() < 0.28;
      let x, y, vx, vy;
      if (fromSide) {
        const left = Math.random() < 0.5;
        x = left ? -halfW - 0.3 : halfW + 0.3;
        y = -halfH * (0.2 + Math.random() * 0.7);
        vx = (left ? 1 : -1) * (2.4 + Math.random() * 2.8) * power;
        vy = (2.6 + Math.random() * 3.2) * power;
      } else {
        x = (Math.random() * 2 - 1) * halfW * 0.82;
        y = -halfH - 0.25 - Math.random() * 0.25;
        vx = (-x / halfW) * (0.7 + Math.random() * 1.1) + (Math.random() - 0.5) * 0.8;
        vy = (4.0 + Math.random() * 3.4) * power;
      }
      c.active = true;
      c.x = x; c.y = y; c.z = (Math.random() - 0.5) * 1.6;
      c.vx = vx; c.vy = vy; c.vz = (Math.random() - 0.5) * 0.9;
      c.g = -(8.2 + Math.random() * 2.4) * Math.max(0.8, power * 0.9);
      c.rx = Math.random() * 6.28; c.ry = Math.random() * 6.28; c.rz = Math.random() * 6.28;
      c.sx = (Math.random() - 0.5) * 13; c.sy = (Math.random() - 0.5) * 13; c.sz = (Math.random() - 0.5) * 9;
      c.life = 0; c.max = 1.35 + Math.random() * 0.75;
      c.size = slotScale * (0.78 + Math.random() * 0.55);
    }
    if (spawned > 0 && !fx.running) {
      fx.running = true;
      fx.last = performance.now();
      fx.raf = requestAnimationFrame(loop);
    }
    return spawned > 0;
  } catch (e) {
    try { console.warn('[dp-coin3d]', (e && e.message) || e); } catch (_) {}
    return false;
  }
}

export function stopCoins() {
  if (!fx) return;
  for (const c of fx.coins) c.active = false;
  if (fx.raf) cancelAnimationFrame(fx.raf);
  fx.raf = 0; fx.running = false;
}

/**
 * Prepare the coin renderer during idle time so the first big win bursts instantly
 * (compiles the instanced coin shader + uploads the 100KB GLB ahead of time).
 */
export async function prewarmCoins(canvas) {
  try {
    if (!canvas) return false;
    if (!fx || fx.canvas !== canvas || fx.canvas.width === 0) {
      await initFx(canvas);
    }
    if (!fx) return false;
    fx.resize();
    if (!fx.warmed) {
      fx.warmed = true;
      fx.renderer.render(fx.scene, fx.camera); // compile shaders now (empty instanced mesh)
      fx.renderer.render(fx.scene, fx.camera);
    }
    return true;
  } catch (e) {
    try { console.warn('[dp-coin3d prewarm]', (e && e.message) || e); } catch (_) {}
    return false;
  }
}

export function isCoinsReady() {
  return !!(fx && fx.warmed);
}

export function isCoinsActive() {
  return !!(fx && fx.running);
}
