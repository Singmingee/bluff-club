// BLUFF CLUB v3.0 — ITEM SKIN [모션 미리보기] 3D viewer modal (#35286 · #35691)
// Opens from a shop ITEM SKIN card → a studio 3D stage plays ONLY the purchased skin's signature 1st-person
// motion (same ItemMotionRig + real CC0 SFX used in-game; no hand models, no oscillators). One clean [다시 재생] button.

import * as THREE from '../../assets/vendor/three.module.js';
import { GLTFLoader } from '../../assets/vendor/GLTFLoader.js';
import { openModal } from '../core/ui.js?v=3.5.5';
import { esc } from '../core/util.js?v=3.5.5';
import { ItemMotionRig, playItemMotionSfx, itemMotionSpec, bakeSkinnedModel } from './item-motion.js?v=3.5.5';
import { secondaryDprCap } from './quality.js?v=3.5.5';

const ASSET_3D = new URL('../../assets/3d/', import.meta.url).href;
export const SLOT_KR = {
  magnifier: '돋보기', saw: '쇠톱', phone: '예언폰', charge: '구급함', drink: '음료 캔', cuffs: '수갑',
  jammer: '재머', steal: '스틸칩', pill: '유효기간 지난 약', invert: '반전기', remote: '리모트',
};
// description of the SKIN's signature motion (shown under the replay button)
export const MOTION_DESC = {
  magnifier: { d: '약실로 직선 줌인', s: '골드 호 궤적 + 360° 림 플레어 회전' },
  saw: { d: '수평 쇠톱질 2회', s: '대각선 3회 쇠톱질 + 미세 금속 스파크' },
  phone: { d: '정면으로 천천히 올림', s: '스냅 상승 + LCD 녹색 펄스 + 진동' },
  charge: { d: '옆에서 슬라이드 인 + 회복 펄스', s: '중앙 상승 + 빠른 에메랄드 글로우' },
  drink: { d: '단순 기울여 마심', s: '차갑게 한 번 흔든 뒤 딥 틸트 + 탄피 회전 배출' },
  cuffs: { d: '직선 이동', s: '회전 투척 + 메탈 락 스냅' },
  jammer: { d: '단순 정지', s: 'LCD 깜빡임 + 무전기 글로우 펄스' },
  steal: { d: '슬라이드 이동', s: '기울인 찌르기 + 붉은 섬광' },
  pill: { d: '단순 기울임', s: '위아래 3회 흔들기 + 삼키기 틸트' },
  invert: { d: '수평 180° 플립', s: '직각 90° 플립 + 짧은 전기 아크 스파크' },
  remote: { d: '정면 누름 2회', s: 'M57 손잡이 쥐기 스냅 + 반동' },
};

const VIEWER_CACHE = {};

function loadGlb(file) {
  if (!VIEWER_CACHE[file]) {
    const loader = new GLTFLoader();
    VIEWER_CACHE[file] = loader.loadAsync(ASSET_3D + file).then((g) => bakeSkinnedModel(g.scene)).catch(() => null);
  }
  return VIEWER_CACHE[file];
}

function fitIdleModel(raw, slot, skinned) {
  const holder = new THREE.Group();
  const inner = raw.clone(true);
  inner.position.set(0, 0, 0); inner.rotation.set(0, 0, 0); inner.scale.set(1, 1, 1);
  holder.add(inner);
  // show the same readable side as the held motion, standing on the studio floor
  const rot = { magnifier: [0, 0, 0], saw: [1.15, 0.1, 0.35], phone: [0, -0.2, 0], charge: [0, -0.3, 0], drink: [0, 0, 0], cuffs: [0, 0.15, 0], jammer: [0, -0.25, 0], steal: [0, 0, -0.3], pill: [0, 0.2, 0], invert: [0, Math.PI, 0], remote: [0.9, -0.3, 0.1] }[slot] || [0, 0, 0];
  holder.rotation.set(rot[0], rot[1], rot[2]);
  holder.userData.idleBaseY = rot[1]; // v3.1 #35914: idle sway orbits this authored yaw (switchboard front = π, never flipped)
  holder.updateMatrixWorld(true);
  let b = new THREE.Box3().setFromObject(holder);
  let sz = b.getSize(new THREE.Vector3());
  const k = 1.5 / (Math.max(sz.x, sz.y, sz.z) || 1);
  holder.scale.multiplyScalar(k);
  holder.updateMatrixWorld(true);
  b = new THREE.Box3().setFromObject(holder);
  const c = b.getCenter(new THREE.Vector3());
  holder.position.x -= c.x; holder.position.z -= c.z; holder.position.y -= b.min.y;
  holder.updateMatrixWorld(true);
  holder.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  return holder;
}

export function openItemPreview(ctx, item) {
  if (!item || !item.slot) return;
  const slot = item.slot;
  const audio = ctx && ctx.audio;
  const desc = MOTION_DESC[slot] || { s: '스킨 전용 사용 모션' };
  let cleanup = null;

  const html = `<div class="item-viewer">
    <div class="item-viewer-stage" id="itemViewerStage">
      <div class="item-viewer-loading" id="itemViewerLoading">3D 스킨 모델 로딩 중…</div>
      <div class="item-viewer-badge en">${esc(SLOT_KR[slot] || slot)} · SKIN MOTION PREVIEW</div>
    </div>
    <div class="item-viewer-bar single">
      <button type="button" class="btn btn-gold item-viewer-btn item-viewer-replay" id="ivBtnReplay">
        <span class="iv-b en">REPLAY</span><span>↻ 다시 재생</span><small>${esc(desc.s)}</small>
      </button>
    </div>
    <p class="item-viewer-note">장착 스킨 <b>${esc(item.name)}</b> 의 전용 1인칭 사용 모션입니다 · <b>다시 재생</b>으로 반복 재생하세요 (실녹음 효과음 · 손 모델 없음)</p>
  </div>`;

  openModal({
    title: `MOTION PREVIEW <span class="modal-kr">${esc(item.name)}</span>`,
    sub: `${esc(item.forItem || SLOT_KR[slot] || '')} 스킨 전용 모션 미리보기`,
    html,
    panelCls: 'modal-item-viewer',
    dismissible: true,
    actions: [{ label: '닫기', cls: 'btn-ghost' }],
    onMount: (back) => {
      const stage = back.querySelector('#itemViewerStage');
      const loadingEl = back.querySelector('#itemViewerLoading');
      const btnReplay = back.querySelector('#ivBtnReplay');
      if (!stage) return;
      let renderer = null;
      let rig = null;
      let raf = 0;
      let disposed = false;
      let idleGroup = null;
      let skinModel = null;
      let autoPlayed = false;
      const clock = { t: 0 };

      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, secondaryDprCap())); // v3.2.3: low 등급 1.0
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        renderer.domElement.className = 'item-viewer-canvas';
        stage.appendChild(renderer.domElement);
      } catch (e) {
        if (loadingEl) loadingEl.textContent = '이 브라우저에서는 3D 미리보기를 표시할 수 없어요.';
        return;
      }

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#0b0d11');
      scene.fog = new THREE.FogExp2('#0b0d11', 0.05);
      const camera = new THREE.PerspectiveCamera(60, 1, 0.02, 60);
      camera.position.set(0, 1.05, 2.55);
      camera.lookAt(0, 0.58, 0);
      scene.add(camera);

      scene.add(new THREE.HemisphereLight('#b4c2dc', '#241a13', 0.95));
      const key = new THREE.DirectionalLight('#ffe2bd', 2.3); key.position.set(1.6, 2.6, 2.3); scene.add(key);
      const rim = new THREE.DirectionalLight('#8fb6ff', 1.6); rim.position.set(-1.9, 1.5, -1.5); scene.add(rim);
      const fill = new THREE.DirectionalLight('#ffffff', 0.65); fill.position.set(-0.4, 0.7, 2.6); scene.add(fill);

      // studio floor + radial grid
      const floor = new THREE.Mesh(new THREE.CircleGeometry(1.9, 64), new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.9, metalness: 0.06 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = -0.001; scene.add(floor);
      const grid = new THREE.GridHelper(3.8, 18, 0x2c3240, 0x1b2029);
      grid.position.y = 0.0005; scene.add(grid);

      const resize = () => {
        if (disposed) return;
        const w = Math.max(80, stage.clientWidth), h = Math.max(80, stage.clientHeight);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      resize();
      window.addEventListener('resize', resize);

      rig = new ItemMotionRig({
        parent: camera,
        container: stage,
        getModel: () => skinModel,
        onSfx: (name) => playItemMotionSfx(audio, name),
        onDone: () => { if (idleGroup) idleGroup.visible = true; },
      });

      const play = () => {
        if (!skinModel || !rig) return false;
        if (idleGroup) idleGroup.visible = false;
        const info = rig.play(slot, { skinned: true });
        return !!info;
      };
      if (btnReplay) btnReplay.addEventListener('click', () => play());

      let last = performance.now();
      const loop = () => {
        if (disposed) return;
        raf = requestAnimationFrame(loop);
        const now = performance.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        clock.t += dt;
        if (idleGroup && idleGroup.visible) {
          // v3.1 #35914 (IMG_1163): previously this overwrote Y to ~0.15 (±0.45) for EVERY slot — the switchboard's
          // authored front yaw (π) was wiped out and its back plate faced the camera. Orbit around the base yaw.
          const baseY = Number(idleGroup.userData.idleBaseY) || 0;
          idleGroup.rotation.y = baseY + Math.sin(clock.t * 0.7) * 0.28;
        }
        if (rig) rig.update(dt);
        renderer.render(scene, camera);
      };

      (async () => {
        const raw = await loadGlb(item.file);
        if (disposed) return;
        if (raw) {
          skinModel = raw;
          skinModel.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
          idleGroup = fitIdleModel(skinModel, slot, true);
          scene.add(idleGroup);
          // v3.1 #35933: prepare + GPU-warm the held holder before the first replay so the preview never hitches
          try { rig.preload(slot, true, skinModel); rig.prewarm(renderer, scene, camera); } catch (_) {}
        }
        if (loadingEl) loadingEl.style.display = 'none';
        loop();
        // auto-play the skin's signature motion as soon as the model is ready
        setTimeout(() => { if (!disposed && !autoPlayed) { autoPlayed = true; play(); } }, 340);
      })().catch(() => {});

      cleanup = () => {
        disposed = true;
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', resize);
        if (rig) { try { rig.dispose(); } catch (_) {} }
        try { renderer.dispose(); } catch (_) {}
        try { renderer.domElement.remove(); } catch (_) {}
      };

      // QA hook (used by the motion-preview mp4 / e2e only)
      window.__itemViewer = {
        slot, item: item.id,
        replay: () => play(),
        play: () => play(),
        info: () => (rig ? { ...rig.info(), idle: !!(idleGroup && idleGroup.visible && !rig.playing), skin: !!skinModel,
          idleYaw: idleGroup ? +Number(idleGroup.rotation.y || 0).toFixed(3) : null,
          idleBaseYaw: idleGroup ? +Number(idleGroup.userData.idleBaseY || 0).toFixed(3) : null } : null),
      };
    },
    onClose: () => {
      try { window.__itemViewer = null; } catch (_) {}
      if (cleanup) { try { cleanup(); } catch (_) {} cleanup = null; }
    },
  });
}

export { itemMotionSpec };
