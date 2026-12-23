// BLUFF CLUB v2.5 — 3D minigame stages: real 52-card GLB (4 deck themes) + Colt Python .357 revolver with built-in animations
import * as THREE from '../../assets/vendor/three.module.js';
import { GLTFLoader } from '../../assets/vendor/GLTFLoader.js';

const ASSET_BASE = new URL('../../assets/3d/', import.meta.url).href;

let CARDS_PROMISE = null;
function loadCardsScene() {
  if (!CARDS_PROMISE) CARDS_PROMISE = new GLTFLoader().loadAsync(ASSET_BASE + 'playing_cards_52.glb').then((g) => g.scene);
  return CARDS_PROMISE;
}

function baseStage(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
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
  key.position.set(-1.2, 2.5, 2.0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005;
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
  return { renderer, scene, camera, key, rim, fill, felt };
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
    window.addEventListener('resize', () => this.resize());
    this._last = performance.now();
    this._init();
  }

  async _init() {
    try {
      const src = await loadCardsScene();
      if (this.destroyed) return;
      // collect one mesh (with its transform baked) per theme + card
      const byName = new Map();
      src.updateMatrixWorld(true);
      // v2.6 #33061: razor-sharp cards — trilinear mipmaps + max anisotropy on the 4096 atlas texture
      const maxAniso = Math.min(8, (this.renderer.capabilities && this.renderer.capabilities.getMaxAnisotropy) ? this.renderer.capabilities.getMaxAnisotropy() : 4);
      src.traverse((o) => {
        if (!o.isMesh) return;
        try {
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) {
            if (!m) continue;
            if (m.map) {
              m.map.anisotropy = maxAniso;
              m.map.magFilter = THREE.LinearFilter;
              m.map.minFilter = THREE.LinearMipmapLinearFilter;
              m.map.generateMipmaps = true;
              m.map.needsUpdate = true;
            }
            if ('roughness' in m) m.roughness = Math.min(m.roughness, 0.72);
            m.needsUpdate = true;
          }
        } catch (_) {}
        const nm = `${o.parent ? o.parent.name : ''}`;
        const m = nm.match(/^(anime|cyberpunk|fantasy|simple)_(.+_of_.+)$/);
        if (!m) return;
        byName.set(`${m[1]}|${m[2]}`, o);
      });
      this._cardMeshes = byName;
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
  }

  _instantiate(cardName, theme) {
    const src = this._cardMeshes && this._cardMeshes.get(`${theme}|${cardName}`);
    if (!src) return null;
    const mesh = src.clone(true);
    mesh.matrixAutoUpdate = false;
    // bake only the mesh's own geometry; wrap fresh (cards share a common local layout)
    const g = new THREE.Group();
    const m2 = new THREE.Mesh(src.geometry, src.material);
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

  _clear() {
    while (this.holder.children.length) this.holder.remove(this.holder.children[0]);
  }

  // Show a card face (theme from equipped CARD SKIN) — returns a flip-in Promise.
  showCard(cardName, { flip = true, slot = 0 } = {}) {
    return new Promise((resolve) => {
      const go = () => {
        this._clear();
        const wrap = this._instantiate(cardName, this.theme);
        if (!wrap) { resolve(false); return; }
        wrap.position.set(slot === 0 ? -0.3 : 0.3, 0.9, 0.02 - slot * 0.04);
        wrap.rotation.y = flip ? Math.PI : 0;
        wrap.rotation.z = slot ? (slot * -0.06) : 0.02;
        this.holder.add(wrap);
        if (!flip) { resolve(true); return; }
        const t0 = performance.now();
        const dur = 360;
        const step = () => {
          if (this.destroyed) { resolve(false); return; }
          const p = Math.min(1, (performance.now() - t0) / dur);
          const e = 1 - Math.pow(1 - p, 3);
          wrap.rotation.y = Math.PI * (1 - e);
          wrap.position.y = 0.9 + Math.sin(p * Math.PI) * 0.08;
          if (p < 1) requestAnimationFrame(step);
          else { wrap.rotation.y = 0; resolve(true); }
        };
        requestAnimationFrame(step);
      };
      if (this.ready) go(); else { const iv = setInterval(() => { if (this.ready) { clearInterval(iv); go(); } }, 60); }
    });
  }

  showBack(slot = 1) {
    // wait for the GLB card map before instancing (CardStage._init is async)
    if (!this.ready || !this._cardMeshes || !this._cardMeshes.size) { setTimeout(() => { if (!this.destroyed) this.showBack(slot); }, 90); return; }
    // face-down card: card mesh covered by an opaque dark card-back plane (single-sided GLB cards)
    this._clear2 = (this.holder.children || []).filter((c) => c.userData && c.userData.slot === slot);
    for (const c of this._clear2) this.holder.remove(c);
    const wrap = this._instantiate('ace_of_spades', this.theme);
    if (!wrap) return;
    const bb = new THREE.Box3().setFromObject(wrap);
    const sz = bb.getSize(new THREE.Vector3());
    const c = bb.getCenter(new THREE.Vector3());
    if (!this._backMat) {
      // v2.6 #33082: 4x resolution card back (512x704) so the face-down card stays crisp beside the HD faces
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 704; const g = cv.getContext('2d');
      g.scale(4, 4);
      g.fillStyle = '#0f1b33'; g.fillRect(0, 0, 128, 176);
      g.strokeStyle = '#c9a45a'; g.lineWidth = 7; g.strokeRect(7, 7, 114, 162);
      g.strokeStyle = 'rgba(201,164,90,.5)'; g.lineWidth = 3;
      for (let i = -176; i < 128; i += 18) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 176, 176); g.stroke(); g.beginPath(); g.moveTo(i + 176, 0); g.lineTo(i, 176); g.stroke(); }
      g.fillStyle = '#0f1b33'; g.beginPath(); g.arc(64, 88, 30, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#e0bd6e'; g.lineWidth = 3; g.beginPath(); g.arc(64, 88, 26, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#e0bd6e'; g.font = 'bold 28px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♠', 64, 90);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      this._backMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0.05, emissive: 0x0a1222, emissiveIntensity: 0.35 });
    }
    const back = new THREE.Mesh(new THREE.PlaneGeometry(sz.x * 0.985, sz.y * 0.985), this._backMat);
    back.position.set(c.x, c.y, bb.max.z + 0.004);
    wrap.add(back);
    wrap.position.set(slot === 0 ? -0.3 : 0.3, 0.9, 0.02 - slot * 0.04);
    wrap.userData.slot = slot;
    this.holder.add(wrap);
  }

  _loop() {
    if (this.destroyed) return;
    this._raf = requestAnimationFrame(() => this._loop());
    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this._raf);
    try { this.renderer.dispose(); } catch (_) {}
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
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this._last = performance.now();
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
      // idle: gently rotate the whole gun toward the viewer
      this.pivot.rotation.y = -0.35;
    } catch (e) { console.warn('[REVOLVER] load failed', e); }
    this.ready = true;
    this._raf = requestAnimationFrame(() => this._loop());
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  _play(name, loop = false) {
    if (!this.mixer || !this.clips || !this.clips[name]) return false;
    try {
      const a = this.mixer.clipAction(this.clips[name]);
      a.reset();
      a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      a.clampWhenFinished = true;
      a.play();
      return true;
    } catch (_) { return false; }
  }

  spinCylinder() {
    if (!this.mixer) return;
    const bulletClips = (this.animNames || []).filter((n) => /Proiettile/i.test(n));
    if (bulletClips.length) {
      const pick = bulletClips[Math.floor(Math.random() * bulletClips.length)];
      this._play(pick, false);
    }
    // mechanical cylinder twitch
    this._cylT = 0.5;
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
    if (this.pivot) this.pivot.rotation.y = -0.35 + Math.sin(now / 2600) * 0.06;
    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this._raf);
    try { this.renderer.dispose(); } catch (_) {}
    if (this.renderer.domElement.parentNode) this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
  }
}
