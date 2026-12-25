// BLUFF CLUB v3.2 #36281/#36771 — MY HP === 1 suspense: low CC0 heartbeat loop + a very subtle red edge vignette breathing.
// Solo + multiplayer. Variant: fast when the remaining opponent(s) are also at 1 HP, slow when only I am at 1 HP.
// Single loop, fade in/out, hard stop on heal (HP >= 2), round/game end, death, or leaving the screen.
import { audio } from './audio.js?v=3.5.2';

let hbActive = false;
let hbFast = false;

function vignetteEl() {
  if (typeof document === 'undefined') return null;
  return document.getElementById('hbVignette');
}

function paintVignette(on, fast) {
  const el = vignetteEl();
  if (!el) return;
  el.classList.toggle('show', !!on);
  el.classList.toggle('fast', !!(on && fast));
  el.setAttribute('aria-hidden', 'true');
}

export function setHeartbeatTension(on, opts = {}) {
  const want = !!on;
  const wantFast = !!(want && opts.fast);
  if (want === hbActive && wantFast === hbFast) { paintVignette(want, wantFast); return hbActive; }
  hbActive = want;
  hbFast = wantFast;
  paintVignette(want, wantFast);
  try {
    if (want) audio.startHeartbeatTension(wantFast);
    else audio.stopHeartbeatTension(0.5);
  } catch (_) {}
  return hbActive;
}

export function stopHeartbeatTension() {
  return setHeartbeatTension(false);
}

export function isHeartbeatTension() {
  return hbActive;
}

export function heartbeatTensionState() {
  let elState = { present: false, shown: false, fast: false };
  try {
    const el = vignetteEl();
    if (el) elState = { present: true, shown: el.classList.contains('show'), fast: el.classList.contains('fast'), anim: getComputedStyle(el).animationName };
  } catch (_) {}
  return Object.assign({ active: hbActive, fast: hbFast }, audio.heartbeatTensionState(), { vignette: elState });
}
