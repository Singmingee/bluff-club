// BLUFF CLUB v2.5 — 3D daily attendance roulette stage (roulette_wheel.glb, CC BY 4.0 Robilben)
import * as THREE from '../../assets/vendor/three.module.js';
import { GLTFLoader } from '../../assets/vendor/GLTFLoader.js';

const ASSET_BASE = new URL('../../assets/3d/', import.meta.url).href;

export class RouletteStage {
  constructor(container) {
    this.container = container;
    this.destroyed = false;
    this.ready = false;
    this.spinning = false;
    this.rotation = 0;
    this._init();
  }

  async _init() {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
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
  }

  // spin so that segment index lands under the pointer. returns Promise resolved when settled.
  spinTo(segIndex, segCount = 24, dur = 3.2, onTick = null) {
    return new Promise((resolve) => {
      if (!this.ready || this.spinning) { resolve(false); return; }
      this.spinning = true;
      const start = this.rotation;
      // final rotation: align the chosen segment centre to the pointer (pointer sits at −Z → angle π)
      const segAng = (Math.PI * 2) / segCount;
      const land = Math.PI - (segIndex + 0.5) * segAng;
      const turns = 4 + Math.floor(Math.random() * 2);
      let delta = ((land - start) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const end = start + delta + turns * Math.PI * 2;
      const t0 = performance.now();
      let lastSeg = -1;
      const step = () => {
        if (this.destroyed) { resolve(false); return; }
        const p = Math.min(1, (performance.now() - t0) / (dur * 1000));
        const e = 1 - Math.pow(1 - p, 3.2);
        const ang = start + (end - start) * e;
        this.rotation = ang;
        const segNow = Math.floor((((Math.PI - ang) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2)) / segAng);
        if (segNow !== lastSeg) {
          lastSeg = segNow;
          if (onTick) { try { onTick(p, segNow); } catch (_) {} }
        }
        if (p < 1) requestAnimationFrame(step);
        else { this.spinning = false; resolve(true); }
      };
      step();
    });
  }

  _loop() {
    if (this.destroyed) return;
    this._raf = requestAnimationFrame(() => this._loop());
    const now = performance.now();
    const dt = Math.min(0.05, (now - this._last) / 1000);
    this._last = now;
    if (this.wheel) this.wheel.rotation.y = this.rotation;
    if (this.pointer) this.pointer.position.y = 0.34 + Math.sin(now / 700) * 0.012;
    if (this.goldLight) this.goldLight.intensity = 3.4 + Math.sin(now / 500) * 1.2;
    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this._raf);
    try { this.renderer && this.renderer.dispose(); } catch (_) {}
    if (this.renderer && this.renderer.domElement && this.renderer.domElement.parentNode) this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
  }
}
