// BLUFF CLUB v2.0 — living 3D basement backdrop for Home & Setup screens.
// The stage/scene is reused between Home ↔ Setup so navigating never rebuilds WebGL from scratch.
import { BuckshotScene } from './scene.js?v=3.2.4';

let shared = null; // { stageEl, canvasHost, scene, readyPromise }

export function disposeHomeStage() {
  if (!shared) return;
  try {
    shared.scene.dispose();
  } catch (_) {}
  try {
    shared.stageEl.remove();
  } catch (_) {}
  shared = null;
}

export function mountHomeStage(root) {
  const host = typeof root === 'string' ? document.querySelector(root) : root;
  if (!host) return { glide: (cb) => cb && cb(), destroy() {}, scene: null, ready: Promise.resolve(false) };

  let created = false;
  if (!shared || !shared.scene || shared.scene.destroyed) {
    created = true;
    host.innerHTML = `
      <div class="home-stage" aria-hidden="true">
        <div class="home-stage-canvas" id="homeStageCanvas"></div>
        <div class="home-stage-tint"></div>
        <div class="home-stage-grain"></div>
        <div class="home-stage-scan"></div>
        <div class="home-stage-fallback"><span>NO SIGNAL · BASEMENT FEED</span></div>
      </div>`;
    const stageEl = host.querySelector('.home-stage');
    const canvasHost = host.querySelector('#homeStageCanvas');
    let scene = null;
    let readyPromise = Promise.resolve(false);
    try {
      scene = new BuckshotScene(canvasHost, { mode: 'home' });
      readyPromise = scene.initPromise
        .then(() => {
          stageEl.classList.add('live');
          return true;
        })
        .catch((e) => {
          console.warn('[BLUFF CLUB] 3D home fallback:', e && e.message ? e.message : e);
          stageEl.classList.add('fallback');
          return false;
        });
    } catch (e) {
      console.warn('[BLUFF CLUB] 3D home init failed:', e && e.message ? e.message : e);
      stageEl.classList.add('fallback');
      scene = null;
    }
    shared = { stageEl, canvasHost, scene, readyPromise };
  } else {
    // Adopt the existing live stage into this screen and resume its eerie orbit.
    host.innerHTML = '';
    host.appendChild(shared.stageEl);
    if (shared.scene) {
      if (shared.scene.ready) shared.scene.mode = 'home';
      shared.scene.resume();
      setTimeout(() => {
        try {
          shared && shared.scene && shared.scene.resize();
        } catch (_) {}
      }, 0);
    }
  }

  const stageEl = shared.stageEl;
  const scene = shared.scene;
  const ready = shared.readyPromise || Promise.resolve(false);
  let gliding = false;

  return {
    scene,
    ready,
    get reused() {
      return !created;
    },
    glide(cb, dur = 1.0) {
      if (gliding) return;
      gliding = true;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        if (cb) cb();
      };
      const goQa = globalThis.__BLUFF_QA__ && globalThis.__BLUFF_QA__.skippedGlide;
      if (!scene || goQa || !scene.ready) {
        finish();
        return;
      }
      scene.mode = 'home';
      scene.glideSeat(finish, dur);
      setTimeout(finish, (dur + 0.35) * 1000);
    },
    destroy() {
      // Detach but keep the WebGL stage alive for the next Home/Setup screen.
      // Dispose happens via disposeHomeStage() when entering a live game or non-3D screen.
      if (shared && shared.stageEl) {
        try {
          shared.stageEl.remove();
        } catch (_) {}
        if (shared.scene) shared.scene.pause();
      }
      host.innerHTML = '';
    },
  };
}
