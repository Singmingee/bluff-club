// BLUFF CLUB v3.0 — 1st-person item use motion rig (#35239 · #35470 · #35491)
// NO hand models are ever blended in: the item itself flies a precise cubic-Bézier trajectory in camera space
// with restrained 3D light glow (+ tiny Kenney CC0 sparks/flares for saw·inverter·magnifier only), tilt, and real recorded SFX (assets/sfx, zero oscillators).
// Every one of the 11 item slots has TWO clearly different choreographies:
//     default  →  the old plain motion (straight zoom · 2× horizontal sawing · simple tilt …)
//     skinned  →  the equipped 3D skin's signature motion (arc + gold rim flare · 3× diagonal sawing + dense sparks …)

import * as THREE from '../../assets/vendor/three.module.js';

export const ITEM_SLOT_KEYS = ['magnifier', 'saw', 'phone', 'charge', 'drink', 'cuffs', 'jammer', 'steal', 'pill', 'invert', 'remote'];

// ---- camera-space constants (camera looks down −Z; +X right, +Y up) ----
const HIDE = [0.16, -0.46, -0.42];   // bottom-right, just below the frame
const F = [0.02, -0.02, -0.54];      // centre focus point in front of the lens

// Held orientation per (slot, skinned) — tuned so each model presents its readable face to the player.
export const HOLD_ROT = {
  magnifier: { d: [1.12, 0.05, 0.08], s: [0.06, 0.0, 0.05] },
  saw: { d: [0.12, 0.08, -0.22], s: [1.12, 0.1, 0.35] },
  phone: { d: [0.06, 0.0, 0.03], s: [0.04, -0.22, 0.04] },
  charge: { d: [0.04, -0.3, 0.03], s: [0.05, -0.38, 0.02] },
  drink: { d: [0.0, 0.0, 0.0], s: [0.0, 0.0, 0.0] },
  cuffs: { d: [1.25, 0.1, 0.05], s: [0.06, 0.16, 0.04] },
  jammer: { d: [0.04, -0.25, 0.03], s: [0.04, -0.22, 0.03] },
  steal: { d: [0.0, 0.0, -0.3], s: [0.1, -0.1, -0.75] },
  pill: { d: [0.04, 0.18, 0.0], s: [0.04, 0.2, 0.0] },
  // v3.1 #35914 (IMG_1163): switchboard skin faces −Z at yaw 0 → held yaw 0 + pose yaw π = front toward the lens
  // (was π + π = 2π → its back plate faced the player)
  invert: { d: [0.04, Math.PI / 2, 0.0], s: [0.04, 0.0, 0.0] },
  remote: { d: [0.22, -0.35, 0.05], s: [1.02, -0.32, 0.12] },
};
export const HOLD_SIZE = {
  magnifier: 0.26, saw: 0.4, phone: 0.27, charge: 0.25, drink: 0.21, cuffs: 0.27,
  jammer: 0.27, steal: 0.27, pill: 0.21, invert: 0.3, remote: 0.32,
};

// ---- math helpers ----
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sg = (p, a, b) => clamp01((p - a) / Math.max(1e-5, b - a));
const smooth = (t) => t * t * (3 - 2 * t);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeIn = (t) => t * t * t;
const bell = (p, a, b) => (p <= a || p >= b ? 0 : Math.sin(sg(p, a, b) * Math.PI));
const pulse = (p, a, b, c, d) => (p <= a || p >= d ? 0 : p < b ? smooth(sg(p, a, b)) : p <= c ? 1 : 1 - smooth(sg(p, c, d)));

// Cubic Bézier on a scratch triple.
function bez3(P, t, out) {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  out[0] = a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0];
  out[1] = a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1];
  out[2] = a * P[0][2] + b * P[1][2] + c * P[2][2] + d * P[3][2];
  return out;
}
const lerp = (a, b, t) => a + (b - a) * t;
const _b = [0, 0, 0];

// enter path P0→F then exit path F→P3 through Béziers; `hold` is the fraction (a..b) fully at focus
function fly(p, P, tIn, tOut) {
  if (p <= 0) { _b[0] = P[0][0]; _b[1] = P[0][1]; _b[2] = P[0][2]; return _b; }
  if (p >= 1) { _b[0] = P[3][0]; _b[1] = P[3][1]; _b[2] = P[3][2]; return _b; }
  if (p < tIn) return bez3(P, easeOut(sg(p, 0, tIn)), _b);
  if (p > tOut) return bez3(P, easeIn(sg(p, tOut, 1)), _b);
  return bez3(P, 1, _b); // at F
}

// Four-control-point path builder: enter handles + focus + exit handles.
function path(P0, H1, Fp, H2, P3) {
  return [P0, H1, Fp, H2, P3];
}
// Custom two-phase fly: enters along cubic [P0,H1,H2,Fp], holds, exits along reversed [Fp,H3,H4,P3].
function fly2(p, path5, tIn, tOut) {
  const [, , , , ] = path5;
  if (p <= 0) { _b[0] = path5[0][0]; _b[1] = path5[0][1]; _b[2] = path5[0][2]; return _b; }
  if (p >= 1) { _b[0] = path5[4][0]; _b[1] = path5[4][1]; _b[2] = path5[4][2]; return _b; }
  if (p < tIn) {
    const t = easeOut(sg(p, 0, tIn));
    const P = [path5[0], path5[1], path5[2], path5[3]];
    return bez3(P, t, _b);
  }
  if (p > tOut) {
    const t = easeIn(sg(p, tOut, 1));
    const Fp = [0.02, -0.02, -0.54];
    const P = [Fp, path5[2], path5[1], path5[0]];
    return bez3(P, t, _b);
  }
  _b[0] = path5[3][0]; _b[1] = path5[3][1]; _b[2] = path5[3][2];
  return _b;
}

// ---- motion specs ----
// pose(p, sk, time, o) fills o.{x,y,z,rx,ry,rz,s} for progress p ∈ [0,1].
// Each item returns an object { dur, skinDur, pose, sfx:{d:[], s:[]}, fx:{d:[], s:[]} }.
// fx entries: { t, type:'glow'|'spark'|'flare'|'flash'|'eject', ... } — no ring meshes, no dot particles (#35670)

function mkItem(key) {
  switch (key) {
    case 'magnifier':
      return {
        dur: 1.15, skinDur: 1.55,
        sfx: { d: [[0.2, 'lens']], s: [[0.15, 'lens'], [0.62, 'mag_click'], [0.98, 'lens']] },
        fx: {
          d: [],
          s: [{ t: 0.46, type: 'glow', color: '#ffd98a', boost: 1.5 }, { t: 0.5, type: 'flare', name: 'flare_01', color: '#ffe9b8', size: 0.17, dur: 0.5, pos: [0.0, 0.07, 0.0], grow: 1.35 }, { t: 0.5, type: 'flash', color: '#ffcf6a', a: 0.1, dur: 0.5 }],
        },
        pose(p, sk, time, o) {
          if (!sk) {
            // DEFAULT — straight-line zoom into the chamber (no arc, no flare)
            const P = [HIDE, [0.09, -0.24, -0.48], [0.02, 0.0, -0.48], F];
            if (p < 0.42) { bez3(P, easeOut(sg(p, 0, 0.42)), _b); }
            else if (p < 0.72) { const q = smooth(sg(p, 0.42, 0.72)); _b[0] = 0.02; _b[1] = 0.0 + q * 0.01; _b[2] = -0.48 - q * 0.11; }
            else { bez3([F, [0.02, 0.0, -0.48], [0.09, -0.24, -0.48], HIDE], easeIn(sg(p, 0.72, 1)), _b); }
            o.x = _b[0]; o.y = _b[1]; o.z = _b[2];
            o.rx = 0.04; o.ry = 0.0; o.rz = 0.02;
            o.s = 1.0;
          } else {
            // SKIN — wide smooth arc sweep + gold rim flare rotation (360° roll)
            const P = [HIDE, [0.26, 0.2, -0.46], [-0.2, 0.16, -0.44], [0.0, -0.01, -0.46]];
            if (p < 0.4) bez3(P, easeOut(sg(p, 0, 0.4)), _b);
            else if (p < 0.74) { const q = smooth(sg(p, 0.4, 0.74)); _b[0] = 0.0; _b[1] = -0.01; _b[2] = -0.46 - q * 0.06; }
            else bez3([[0.0, -0.01, -0.46], [-0.2, 0.16, -0.44], [0.26, 0.2, -0.46], HIDE], easeIn(sg(p, 0.74, 1)), _b);
            o.x = _b[0]; o.y = _b[1]; o.z = _b[2];
            const spin = smooth(sg(p, 0.36, 0.74));
            o.rx = 0.04 + Math.sin(p * Math.PI * 2) * 0.12;
            o.ry = spin * Math.PI * 2;
            o.rz = -0.25 + spin * 0.5 + Math.sin(time * 3) * 0.04 * bell(p, 0.4, 0.8);
            o.s = 1.08 + bell(p, 0.4, 0.78) * 0.14;
          }
        },
      };

    case 'saw':
      return {
        dur: 1.2, skinDur: 1.6,
        sfx: { d: [[0.12, 'saw'], [0.42, 'tool_scrape'], [0.74, 'tool_scrape']], s: [[0.1, 'saw'], [0.34, 'tool_scrape'], [0.56, 'tool_scrape'], [0.78, 'tool_scrape'], [0.84, 'metal_hit']] },
        fx: {
          d: [{ t: 0.4, type: 'glow', color: '#ffb65a', boost: 0.7 }, { t: 0.72, type: 'glow', color: '#ffb65a', boost: 0.7 }],
          s: [{ t: 0.3, type: 'glow', color: '#ff9a3a', boost: 1.3 }, { t: 0.32, type: 'spark', name: 'spark_05', count: 3, color: '#ffc27a', size: 0.022, speed: 0.42 }, { t: 0.52, type: 'glow', color: '#ffb04a', boost: 1.4 }, { t: 0.54, type: 'spark', name: 'spark_01', count: 2, color: '#ffd08a', size: 0.03, speed: 0.34 }, { t: 0.74, type: 'glow', color: '#ff8a2a', boost: 1.6 }, { t: 0.76, type: 'spark', name: 'spark_05', count: 4, color: '#ffb45c', size: 0.024, speed: 0.5 }, { t: 0.82, type: 'flash', color: '#ff9d3c', a: 0.1, dur: 0.28 }],
        },
        pose(p, sk, time, o) {
          const P = [HIDE, [0.2, -0.16, -0.46], [0.08, -0.06, -0.48], [0.0, 0.02, -0.5]];
          if (p < 0.24) bez3(P, easeOut(sg(p, 0, 0.24)), _b);
          else if (p < 0.84) { _b[0] = 0.0; _b[1] = 0.02; _b[2] = -0.5; }
          else bez3([[0.0, 0.02, -0.5], [0.08, -0.06, -0.48], [0.2, -0.16, -0.46], HIDE], easeIn(sg(p, 0.84, 1)), _b);
          o.x = _b[0]; o.y = _b[1]; o.z = _b[2];
          if (!sk) {
            // DEFAULT — 2 horizontal strokes
            const s = bell(p, 0.26, 0.82);
            const osc = Math.sin(sg(p, 0.26, 0.82) * Math.PI * 4);
            o.x += osc * 0.1 * s;
            o.y += Math.abs(osc) * -0.008;
            o.rx = 0.12; o.ry = 0.1; o.rz = -0.1 + osc * 0.06;
            o.s = 1.0;
          } else {
            // SKIN — 3 rough diagonal strokes (hand saw), deeper travel
            const q = sg(p, 0.24, 0.84);
            const osc = Math.sin(q * Math.PI * 6);
            const s = bell(p, 0.24, 0.84);
            o.x += osc * 0.115 * s;
            o.y += -osc * 0.085 * s;
            o.rx = 0.1; o.ry = 0.22; o.rz = -0.42 + osc * 0.16;
            o.s = 1.06;
          }
        },
      };

    case 'phone':
      return {
        dur: 1.05, skinDur: 1.5,
        sfx: { d: [[0.2, 'phone_beep']], s: [[0.04, 'mech_click'], [0.2, 'phone_beep'], [0.46, 'phone_beep'], [0.72, 'phone_beep'], [0.28, 'buzz'], [0.54, 'buzz']] },
        fx: {
          d: [],
          s: [{ t: 0.16, type: 'flash', color: '#37ff86', a: 0.05, dur: 1.05 }, { t: 0.16, type: 'glow', color: '#52ff90', boost: 1.05 }, { t: 0.45, type: 'glow', color: '#52ff90', boost: 1.15 }, { t: 0.72, type: 'glow', color: '#52ff90', boost: 1.05 }],
        },
        pose(p, sk, time, o) {
          const P = sk ? [HIDE, [0.1, -0.1, -0.42], [0.04, 0.02, -0.44], [0.03, 0.03, -0.46]] : [HIDE, [0.12, -0.24, -0.48], [0.05, -0.04, -0.52], [0.04, 0.0, -0.54]];
          const tIn = sk ? 0.16 : 0.34, tOut = sk ? 0.82 : 0.76;
          if (p < tIn) bez3(P, sk ? easeOut(sg(p, 0, tIn)) : smooth(sg(p, 0, tIn)), _b);
          else if (p < tOut) { _b[0] = P[3][0]; _b[1] = P[3][1]; _b[2] = P[3][2]; if (sk && p < 0.3) { const ov = bell(p, 0.12, 0.32); _b[1] += ov * 0.045; } }
          else bez3([P[3], P[2], P[1], P[0]], easeIn(sg(p, tOut, 1)), _b);
          o.x = _b[0]; o.y = _b[1]; o.z = _b[2];
          if (!sk) {
            o.rx = 0.05; o.ry = -0.12; o.rz = 0.03;
            o.s = 1.0;
          } else {
            // SKIN — snap rise + vibrate jitter + flip-open roll
            const vib = bell(p, tIn, tOut) * Math.sin(time * 90) * 0.004;
            o.x += vib; o.y += Math.cos(time * 76) * 0.002 * bell(p, tIn, tOut);
            o.rx = 0.05; o.ry = -0.22 + Math.sin(sg(p, 0.16, 0.36) * Math.PI) * 0.5; o.rz = 0.03 + Math.sin(time * 60) * 0.012 * bell(p, tIn, tOut);
            o.s = 1.12 + bell(p, 0.12, 0.32) * 0.1;
          }
        },
      };

    case 'charge':
      return {
        dur: 1.15, skinDur: 1.4,
        sfx: { d: [[0.28, 'heal_charge']], s: [[0.06, 'medkit'], [0.2, 'heal_charge'], [0.58, 'heal_powerup']] },
        fx: {
          d: [{ t: 0.45, type: 'flash', color: '#c9ffd8', a: 0.09, dur: 0.45 }, { t: 0.45, type: 'glow', color: '#d6ffe2', boost: 0.8 }],
          s: [{ t: 0.22, type: 'glow', color: '#34ff9c', boost: 0.85 }, { t: 0.42, type: 'glow', color: '#34ff9c', boost: 1.0 }, { t: 0.62, type: 'glow', color: '#34ff9c', boost: 1.05 }, { t: 0.5, type: 'flash', color: '#2dff8a', a: 0.055, dur: 0.6 }],
        },
        pose(p, sk, time, o) {
          if (!sk) {
            // DEFAULT — side slide in + single slow heal pulse
            const P = [[0.36, -0.22, -0.46], [0.24, -0.12, -0.48], [0.1, -0.04, -0.5], [0.03, -0.03, -0.52]];
            if (p < 0.36) bez3(P, smooth(sg(p, 0, 0.36)), _b);
            else if (p < 0.74) { _b[0] = 0.03; _b[1] = -0.03; _b[2] = -0.52; }
            else bez3([P[3], P[2], P[1], P[0]], easeIn(sg(p, 0.74, 1)), _b);
            o.x = _b[0]; o.y = _b[1]; o.z = _b[2];
            o.rx = 0.04; o.ry = -0.3; o.rz = 0.03;
            o.s = 1.0 + bell(p, 0.36, 0.74) * 0.06;
          } else {
            // SKIN — centre rise from below + fast emerald glow
            const P = [[0.0, -0.48, -0.48], [0.0, -0.3, -0.44], [0.0, -0.06, -0.42], [0.0, 0.02, -0.42]];
            if (p < 0.34) bez3(P, easeOut(sg(p, 0, 0.34)), _b);
            else if (p < 0.76) { _b[0] = 0.0; _b[1] = 0.02 + Math.sin(time * 14) * 0.004; _b[2] = -0.42; }
            else bez3([P[3], P[2], P[1], P[0]], easeIn(sg(p, 0.76, 1)), _b);
            o.x = _b[0]; o.y = _b[1]; o.z = _b[2];
            o.rx = 0.05; o.ry = -0.38; o.rz = Math.sin(time * 10) * 0.02;
            o.s = 1.14 + bell(p, 0.12, 0.36) * 0.12;
          }
        },
      };

    case 'drink':
      return {
        dur: 1.15, skinDur: 1.5,
        sfx: { d: [[0.14, 'can_open'], [0.48, 'can_gulp']], s: [[0.1, 'can_open'], [0.24, 'can_fizz'], [0.3, 'rattle'], [0.66, 'can_gulp'], [0.8, 'shell_spin']] },
        fx: {
          d: [],
          s: [{ t: 0.26, type: 'glow', color: '#cfe9ff', boost: 0.8 }, { t: 0.78, type: 'eject', color: '#ffd77a' }],
        },
        pose(p, sk, time, o) {
          const P = [HIDE, [0.12, -0.2, -0.46], [0.04, -0.04, -0.46], [0.02, -0.02, -0.48]];
          if (p < 0.26) bez3(P, easeOut(sg(p, 0, 0.26)), _b);
          else if (p < 0.78) { _b[0] = 0.02; _b[1] = -0.02; _b[2] = -0.48; }
          else bez3([P[3], P[2], P[1], P[0]], easeIn(sg(p, 0.78, 1)), _b);
          o.x = _b[0]; o.y = _b[1]; o.z = _b[2];
          if (!sk) {
            // DEFAULT — single simple tilt back
            const tilt = bell(p, 0.3, 0.74);
            o.rx = -0.75 * tilt; o.ry = 0.0; o.rz = 0.04 * tilt;
            o.s = 1.0;
          } else {
            // SKIN — one cold shake then deep tilt
            const sh = bell(p, 0.26, 0.44) * Math.sin(sg(p, 0.26, 0.44) * Math.PI * 4);
            o.x += sh * 0.035; o.y += Math.abs(sh) * 0.01;
            const tilt = bell(p, 0.48, 0.86);
            o.rx = -1.3 * tilt; o.ry = sh * 0.4; o.rz = sh * 0.35 + tilt * 0.08;
            o.s = 1.08 + bell(p, 0.26, 0.44) * 0.05;
          }
        },
      };

    case 'cuffs':
      return {
        dur: 1.1, skinDur: 1.4,
        sfx: { d: [[0.2, 'cuffs'], [0.58, 'cuffs_lock']], s: [[0.06, 'rattle'], [0.56, 'cuffs_lock'], [0.62, 'cuffs_2']] },
        fx: {
          d: [],
          s: [{ t: 0.58, type: 'glow', color: '#ffe2a6', boost: 1.4 }, { t: 0.58, type: 'flash', color: '#ffe9c2', a: 0.08, dur: 0.25 }],
        },
        pose(p, sk, time, o) {
          const P = [HIDE, [0.14, -0.16, -0.46], [0.06, -0.05, -0.48], [0.02, -0.03, -0.5]];
          if (p < 0.3) bez3(P, sk ? easeOut(sg(p, 0, 0.3)) : smooth(sg(p, 0, 0.3)), _b);
          else if (p < 0.78) { _b[0] = 0.02; _b[1] = -0.03; _b[2] = -0.5; }
          else bez3([P[3], P[2], P[1], P[0]], easeIn(sg(p, 0.78, 1)), _b);
          o.x = _b[0]; o.y = _b[1]; o.z = _b[2];
          if (!sk) {
            // DEFAULT — straight move, no spin
            o.rx = 0.04; o.ry = 0.1; o.rz = 0.04;
            o.s = 1.0 + bell(p, 0.5, 0.7) * 0.05;
          } else {
            // SKIN — spinning throw + metal lock snap punch
            const spin = sg(p, 0.06, 0.56);
            const snap = bell(p, 0.56, 0.72);
            o.rx = 0.04 + Math.sin(spin * Math.PI) * 0.5; o.ry = spin * Math.PI * 2; o.rz = (1 - easeOut(spin)) * 1.4 + snap * 0.25;
            o.s = 1.06 + snap * 0.18;
          }
        },
      };

    case 'steal':
      return {
        dur: 1.1, skinDur: 1.35,
        sfx: { d: [[0.14, 'chip_clink'], [0.42, 'steal']], s: [[0.14, 'tool_scrape'], [0.42, 'metal_hit'], [0.46, 'steal']] },
        fx: {
          d: [{ t: 0.42, type: 'glow', color: '#ffe1a1', boost: 0.7 }],
          s: [{ t: 0.42, type: 'flash', color: '#ff2b3a', a: 0.12, dur: 0.45 }, { t: 0.42, type: 'glow', color: '#ff4a52', boost: 1.4 }],
        },
        pose(p, sk, time, o) {
          if (!sk) {
            // DEFAULT — slide across (no thrust)
            const P = [[0.32, -0.14, -0.5], [0.12, -0.06, -0.5], [-0.12, -0.04, -0.5], [-0.26, -0.08, -0.48]];
            if (p < 0.62) bez3(P, smooth(sg(p, 0, 0.62)), _b);
            else { _b[0] = -0.26; _b[1] = -0.08; _b[2] = -0.48; }
            if (p > 0.78) { const q = easeIn(sg(p, 0.78, 1)); _b[0] = lerp(-0.26, HIDE[0], q); _b[1] = lerp(-0.08, HIDE[1], q); _b[2] = lerp(-0.48, HIDE[2], q); }
            o.x = _b[0]; o.y = _b[1]; o.z = _b[2];
            o.rx = 0.04; o.ry = 0; o.rz = -0.3;
            o.s = 1.0;
          } else {
            // SKIN — tilted syringe stab + red flash
            const P = [HIDE, [0.16, -0.1, -0.44], [0.08, -0.02, -0.44], [0.02, 0.0, -0.46]];
            if (p < 0.3) bez3(P, easeOut(sg(p, 0, 0.3)), _b);
            else if (p < 0.78) { _b[0] = 0.02; _b[1] = 0.0; _b[2] = -0.46; }
            else bez3([P[3], P[2], P[1], P[0]], easeIn(sg(p, 0.78, 1)), _b);
            const stab = bell(p, 0.34, 0.62);
            o.x = _b[0] - stab * 0.04; o.y = _b[1] - stab * 0.03; o.z = _b[2] - stab * 0.2;
            o.rx = 0.1; o.ry = -0.1; o.rz = -0.75 + stab * 0.3;
            o.s = 1.12 + stab * 0.12;
          }
        },
      };

    case 'invert':
      return {
        dur: 1.1, skinDur: 1.45,
        sfx: { d: [[0.28, 'switch_click'], [0.34, 'invert']], s: [[0.18, 'switch_click'], [0.42, 'zap'], [0.46, 'invert']] },
        fx: {
          d: [{ t: 0.32, type: 'glow', color: '#b9eeff', boost: 0.7 }],
          s: [{ t: 0.42, type: 'glow', color: '#a8f0ff', boost: 1.25 }, { t: 0.42, type: 'flare', name: 'trace_03', color: '#cff4ff', size: 0.2, dur: 0.2, pos: [0.0, 0.0, 0.0], grow: 1.2 }, { t: 0.44, type: 'spark', name: 'spark_03', count: 2, color: '#dff6ff', size: 0.028, speed: 0.45 }, { t: 0.46, type: 'flare', name: 'trace_05', color: '#fff2b0', size: 0.16, dur: 0.16, pos: [0.02, 0.02, 0.01], grow: 1.2 }, { t: 0.42, type: 'flash', color: '#9fe8ff', a: 0.12, dur: 0.38 }],
        },
        pose(p, sk, time, o) {
          const P = [HIDE, [0.12, -0.16, -0.46], [0.04, -0.04, -0.46], [0.02, -0.01, -0.48]];
          if (p < 0.26) bez3(P, easeOut(sg(p, 0, 0.26)), _b);
          else if (p < 0.8) { _b[0] = 0.02; _b[1] = -0.01; _b[2] = -0.48; }
          else bez3([P[3], P[2], P[1], P[0]], easeIn(sg(p, 0.8, 1)), _b);
          o.x = _b[0]; o.y = _b[1]; o.z = _b[2];
          if (!sk) {
            // DEFAULT — horizontal 180° flip (around Y)
            const q = smooth(sg(p, 0.3, 0.62));
            o.rx = 0.04; o.ry = 0.15 + q * Math.PI; o.rz = 0.0;
            o.s = 1.0;
          } else {
            // SKIN — right-angle (90° around Z) snap flip + gauge slide + jolt
            const q = easeOut(sg(p, 0.24, 0.44));
            const jolt = bell(p, 0.4, 0.58);
            o.rx = 0.04 + jolt * Math.sin(time * 70) * 0.02;
            o.ry = Math.PI; o.rz = q * (Math.PI / 2) + Math.sin(time * 50) * 0.02 * jolt;
            o.x += Math.sin(time * 64) * 0.006 * jolt;
            o.s = 1.12 + bell(p, 0.24, 0.46) * 0.1;
          }
        },
      };

    case 'jammer':
      return {
        dur: 1.15, skinDur: 1.5,
        sfx: { d: [[0.18, 'jammer']], s: [[0.08, 'jammer'], [0.3, 'phone_beep'], [0.56, 'phone_beep'], [0.82, 'phone_beep']] },
        fx: {
          d: [],
          s: [{ t: 0.22, type: 'glow', color: '#58e0ff', boost: 1.4 }, { t: 0.44, type: 'glow', color: '#6fe8ff', boost: 1.4 }, { t: 0.64, type: 'glow', color: '#ff6a78', boost: 1.5 }, { t: 0.3, type: 'flash', color: '#58e0ff', a: 0.08, dur: 0.85 }],
        },
        pose(p, sk, time, o) {
          const P = [HIDE, [0.12, -0.16, -0.46], [0.05, -0.05, -0.48], [0.03, -0.03, -0.5]];
          if (p < 0.28) bez3(P, easeOut(sg(p, 0, 0.28)), _b);
          else if (p < 0.8) { _b[0] = 0.03; _b[1] = -0.03; _b[2] = -0.5; }
          else bez3([P[3], P[2], P[1], P[0]], easeIn(sg(p, 0.8, 1)), _b);
          o.x = _b[0]; o.y = _b[1]; o.z = _b[2];
          if (!sk) {
            // DEFAULT — simply stops & holds still
            o.rx = 0.04; o.ry = -0.2; o.rz = 0.0;
            o.s = 1.0;
          } else {
            // SKIN — tactical radio: LCD blink + static wave rings + antenna wobble
            const vib = bell(p, 0.28, 0.84) * Math.sin(time * 85) * 0.003;
            o.x += vib; o.y += Math.cos(time * 70) * 0.0015 * bell(p, 0.28, 0.84);
            o.rx = 0.04; o.ry = -0.22 + Math.sin(time * 9) * 0.05 * bell(p, 0.28, 0.84); o.rz = 0.03 + Math.sin(sg(p, 0.08, 0.3) * Math.PI) * 0.14;
            o.s = 1.14 + bell(p, 0.08, 0.32) * 0.1;
          }
        },
      };

    case 'remote':
      return {
        dur: 1.1, skinDur: 1.35,
        sfx: { d: [[0.3, 'switch_click'], [0.36, 'phone_beep']], s: [[0.12, 'mech_clunk'], [0.24, 'switch_click'], [0.32, 'zap']] },
        fx: {
          d: [],
          s: [{ t: 0.34, type: 'glow', color: '#ffb04a', boost: 1.3 }, { t: 0.34, type: 'flash', color: '#ff9a3c', a: 0.08, dur: 0.32 }],
        },
        pose(p, sk, time, o) {
          const P = [HIDE, [0.12, -0.16, -0.46], [0.04, -0.05, -0.46], [0.02, -0.02, -0.48]];
          if (p < 0.28) bez3(P, easeOut(sg(p, 0, 0.28)), _b);
          else if (p < 0.8) { _b[0] = 0.02; _b[1] = -0.02; _b[2] = -0.48; }
          else bez3([P[3], P[2], P[1], P[0]], easeIn(sg(p, 0.8, 1)), _b);
          o.x = _b[0]; o.y = _b[1]; o.z = _b[2];
          if (!sk) {
            // DEFAULT — two small forward presses
            const pr = Math.max(bell(p, 0.36, 0.5), bell(p, 0.56, 0.7));
            o.z -= pr * 0.035;
            o.rx = 0.2; o.ry = -0.3; o.rz = 0.05;
            o.s = 1.0;
          } else {
            // SKIN — M57 detonator: grip snap + recoil kick
            const snap = bell(p, 0.1, 0.24);
            const kick = bell(p, 0.3, 0.62);
            o.z += kick * 0.11; o.y += kick * 0.03;
            o.rx = 0.2 + kick * 0.32 - snap * 0.1; o.ry = -0.32; o.rz = 0.12 + snap * 0.2 + kick * 0.1;
            o.s = 1.12 + snap * 0.08;
          }
        },
      };

    case 'pill':
      return {
        dur: 1.05, skinDur: 1.55,
        sfx: { d: [[0.16, 'rattle'], [0.42, 'medkit']], s: [[0.08, 'rattle'], [0.28, 'rattle'], [0.48, 'rattle'], [0.86, 'can_gulp'], [1.02, 'heal_charge']] },
        fx: {
          d: [{ t: 0.45, type: 'flash', color: '#c9ffd8', a: 0.07, dur: 0.4 }, { t: 0.45, type: 'glow', color: '#d6ffe2', boost: 0.7 }],
          s: [{ t: 0.78, type: 'glow', color: '#57ff9f', boost: 1.3 }, { t: 0.94, type: 'flash', color: '#4dff92', a: 0.1, dur: 0.5 }],
        },
        pose(p, sk, time, o) {
          const P = [HIDE, [0.12, -0.16, -0.46], [0.04, -0.05, -0.46], [0.02, -0.02, -0.48]];
          if (p < 0.26) bez3(P, easeOut(sg(p, 0, 0.26)), _b);
          else if (p < 0.8) { _b[0] = 0.02; _b[1] = -0.02; _b[2] = -0.48; }
          else bez3([P[3], P[2], P[1], P[0]], easeIn(sg(p, 0.8, 1)), _b);
          o.x = _b[0]; o.y = _b[1]; o.z = _b[2];
          if (!sk) {
            // DEFAULT — simple tilt
            const tilt = bell(p, 0.34, 0.72);
            o.rx = 0.04 - tilt * 0.55; o.ry = 0.15; o.rz = 0.03;
            o.s = 1.0;
          } else {
            // SKIN — 3 up/down shakes then swallow tilt
            const sh = bell(p, 0.22, 0.62) * Math.sin(sg(p, 0.22, 0.62) * Math.PI * 6);
            o.y += sh * 0.04;
            const tilt = bell(p, 0.68, 0.94);
            o.rx = 0.04 + sh * 0.12 - tilt * 1.15; o.ry = 0.18 + sh * 0.25; o.rz = sh * 0.2;
            o.s = 1.08 + bell(p, 0.22, 0.62) * 0.05;
          }
        },
      };
  }
  return null;
}

const SPEC_CACHE = {};
export function itemMotionSpec(key) {
  if (!SPEC_CACHE[key]) SPEC_CACHE[key] = mkItem(key);
  return SPEC_CACHE[key];
}

// ---- canvas VFX textures (radial dot · glow) ----
// v3.0: some Sketchfab item skins (Nokia 2720 Flip) are skinned meshes with armature-driven bind transforms.
// Cloning a SkinnedMesh breaks its skeleton binding (it renders giant / at bind-pose scale), so we BAKE every
// SkinnedMesh into a plain static Mesh once right after loading — Box3 normalisation, cloning and the motion
// rig then behave exactly like any other prop.
export function bakeSkinnedModel(root) {
  if (!root) return root;
  root.updateMatrixWorld(true);
  const targets = [];
  root.traverse((o) => { if (o && o.isSkinnedMesh) targets.push(o); });
  for (const sm of targets) {
    try {
      sm.updateMatrixWorld(true);
      const geo = sm.geometry.clone();
      const pos = geo.attributes.position;
      if (!pos) continue;
      const v = new THREE.Vector3();
      const cnt = pos.count;
      for (let i = 0; i < cnt; i++) {
        v.fromBufferAttribute(pos, i);
        if (typeof sm.applyBoneTransform === 'function') sm.applyBoneTransform(i, v);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      pos.needsUpdate = true;
      geo.deleteAttribute('skinIndex');
      geo.deleteAttribute('skinWeight');
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      const mat = Array.isArray(sm.material) ? sm.material : sm.material;
      const mats = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        if (!m) continue;
        // blended prop glass reads as ghost-white in the dark cellar — make it an opaque lit prop
        if (m.transparent) { m.transparent = false; m.depthWrite = true; m.alphaTest = m.alphaTest || 0.01; }
        if ('emissiveIntensity' in m && m.emissiveIntensity > 0.75) m.emissiveIntensity = 0.75;
        m.needsUpdate = true;
      }
      const plain = new THREE.Mesh(geo, sm.material);
      plain.name = sm.name || 'baked_' + (sm.id || '');
      plain.position.copy(sm.position);
      plain.quaternion.copy(sm.quaternion);
      plain.scale.copy(sm.scale);
      plain.visible = sm.visible;
      if (sm.parent) {
        const idx = sm.parent.children.indexOf(sm);
        if (idx >= 0) sm.parent.children[idx] = plain;
        else sm.parent.add(plain);
        plain.parent = sm.parent;
      } else {
        root.add(plain);
      }
      sm.visible = false;
      if (sm.parent) sm.parent.remove(sm);
    } catch (_) {}
  }
  root.updateMatrixWorld(true);
  return root;
}

// ---- Kenney Particle Pack (CC0) sprites — tiny, restrained cellar-tone sparks / flares (#35670) ----
const SPRITE_TEX = {};
const SPRITE_BASE = 'assets/vfx/item/';
function spriteTexture(name) {
  const file = String(name || 'spark_01');
  if (SPRITE_TEX[file] !== undefined) return SPRITE_TEX[file];
  const key = SPRITE_BASE + file + '.webp';
  const cached = THREE.Cache.get(key);
  if (cached) { SPRITE_TEX[file] = cached; return cached; }
  let tex = null;
  try {
    tex = new THREE.TextureLoader().load(key, undefined, undefined, () => {});
    tex.colorSpace = THREE.SRGBColorSpace;
    THREE.Cache.add(key, tex);
  } catch (_) { tex = null; }
  SPRITE_TEX[file] = tex;
  return tex;
}

// v3.1 #35670/#35933: every Kenney sprite used by the motion specs — preloaded + GPU-warmed once at scene ready
// so the first saw / inverter / magnifier use never uploads a texture mid-animation.
export const ITEM_MOTION_SPRITES = ['spark_01', 'spark_03', 'spark_05', 'flare_01', 'trace_03', 'trace_05'];
export function preloadItemMotionSprites() {
  try { for (const n of ITEM_MOTION_SPRITES) spriteTexture(n); } catch (_) {}
  return Promise.resolve(ITEM_MOTION_SPRITES);
}

// Clone + normalise a raw model for holding: apply held orientation, scale to holdSize, centre on origin.
function mountHeldModel(raw, key, skinned) {
  const holder = new THREE.Group();
  const inner = raw.clone(true);
  inner.position.set(0, 0, 0); inner.rotation.set(0, 0, 0); inner.scale.set(1, 1, 1);
  inner.traverse((o) => {
    if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.raycast = () => {}; }
  });
  holder.add(inner);
  const hr = (HOLD_ROT[key] && (skinned ? HOLD_ROT[key].s : HOLD_ROT[key].d)) || [0, 0, 0];
  holder.rotation.set(hr[0], hr[1], hr[2]);
  holder.updateMatrixWorld(true);
  let b = new THREE.Box3().setFromObject(holder);
  const sz = b.getSize(new THREE.Vector3());
  const max = Math.max(sz.x, sz.y, sz.z) || 1;
  const k = (HOLD_SIZE[key] || 0.26) / max;
  holder.scale.multiplyScalar(k);
  holder.updateMatrixWorld(true);
  b = new THREE.Box3().setFromObject(holder);
  const c = b.getCenter(new THREE.Vector3());
  holder.position.sub(c);
  holder.updateMatrixWorld(true);
  return holder;
}

export class ItemMotionRig {
  // opts: { parent (camera or scene root), container (for flash overlay), getModel(key, skinned) -> raw Object3D | null,
  //         onSfx(name), onDone(), scale (rig size multiplier) }
  constructor(opts = {}) {
    this.parent = opts.parent || null;
    this.container = opts.container || null;
    this.getModel = opts.getModel || (() => null);
    this.onSfx = opts.onSfx || (() => {});
    this.onDone = opts.onDone || (() => {});
    this.sizeScale = opts.sizeScale || 1;
    this.root = new THREE.Group();
    this.root.visible = false;
    if (this.parent) this.parent.add(this.root);
    this.active = null; // { key, skinned, t, dur, spec, prop, fired, idx }
    this.sprites = [];
    this.shells = [];
    this.glow = null;
    // v3.1 #35933: per-model prepared holders + reusable pose scratch + shared shell tokens — zero per-play cloning
    this.holderCache = {};
    this._poseOut = { x: 0, y: 0, z: -0.5, rx: 0, ry: 0, rz: 0, s: 1 };
    this._spinShellTpl = null;
    this._warmGroup = null;
    // key light that softly reveals the held prop — placed ~0.4 m out so it never blows the surface out to white
    // v3.1 #35933: parented to the camera (not to root) so its light count stays constant even while root is hidden —
    // otherwise toggling root.visible would change the scene light count and force a full shader recompile on every item use.
    this.light = new THREE.PointLight('#ffe2b0', 0, 2.4, 2);
    this.light.position.set(0.06, 0.2, 0.34);
    if (this.parent) this.parent.add(this.light); else this.root.add(this.light);
    this._glowColor = new THREE.Color('#ffe2b0');
    this._targetColor = new THREE.Color('#ffe2b0');
    this._baseColor = new THREE.Color('#ffe2b0');
    this._kick = 0;
    this._glowLevel = 0;
    this._glowTarget = 0;
    this._overlay = null;
    this._overlayLevel = 0;
    this._overlayColor = '#ffffff';
    this.time = 0;
    if (this.container && typeof document !== 'undefined') {
      const el = document.createElement('div');
      el.className = 'item-motion-flash';
      el.setAttribute('aria-hidden', 'true');
      this.container.appendChild(el);
      this._overlay = el;
    }
  }

  get playing() { return !!this.active; }

  info() {
    const a = this.active;
    return a ? { key: a.key, skinned: a.skinned, t: +a.t.toFixed(3), dur: a.dur, p: +(clamp01(a.t / a.dur)).toFixed(3), sku: a.sig } : null;
  }

  setParent(p) { if (this.root.parent) this.root.parent.remove(this.root); this.parent = p; if (p) p.add(this.root); }

  // v3.1 #35933: build (once) and return the prepared holder for a raw model — reused on every play() call
  _holderId(key, skinned, raw) { return `${key}:${skinned ? 's' : 'd'}:${(raw && raw.uuid) || 'u'}`; }
  preload(key, skinned, raw) {
    if (!raw) return null;
    this.holderCache = this.holderCache || (this.holderCache = {});
    const id = this._holderId(key, skinned, raw);
    let h = this.holderCache[id];
    if (!h) {
      h = mountHeldModel(raw, key, skinned);
      if (this.sizeScale !== 1) h.scale.multiplyScalar(this.sizeScale);
      this.holderCache[id] = h;
    }
    return h;
  }

  // v3.1 #35933: GPU warm-up — put every cached holder + one sprite of each Kenney texture + the spin-shell token
  // in front of the lens for ONE off-screen frame so shaders compile and textures upload at scene-ready time.
  // (Both the scene and the [모션 미리보기] viewer call this; the rig light is ALWAYS in the graph — only intensity toggles.)
  prewarm(renderer, scene, camera) {
    if (!renderer || !scene || !camera) return Promise.resolve(false);
    try {
      if (this._warmGroup && this._warmGroup.parent) this._warmGroup.parent.remove(this._warmGroup);
      const warm = new THREE.Group();
      warm.name = '__itemMotionWarm';
      warm.position.set(0, 0, -1.0);
      warm.scale.setScalar(0.12); // tiny cluster in the centre of the lens — still fully shaded & uploaded
      const holders = Object.values(this.holderCache || {});
      for (const h of holders) {
        if (!h) continue;
        h.visible = true;
        warm.add(h);
      }
      for (const name of ITEM_MOTION_SPRITES) {
        const tex = spriteTexture(name);
        if (!tex) continue;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xffffff, transparent: true, opacity: 0.02, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        sp.scale.set(0.2, 0.2, 1);
        warm.add(sp);
      }
      const tpl = this._ensureSpinShellTpl();
      if (tpl) { const c = tpl.clone(true); c.visible = true; warm.add(c); }
      camera.add(warm);
      this._warmGroup = warm;
      // compile every material in the scene graph (including the warm-up props) for the current light rig
      try { renderer.compile(scene, camera); } catch (_) {}
      // one real frame renders the warm props → uploads their textures/buffers to the GPU now instead of mid-motion
      try { this._prevRootVisible = this.root.visible; this.root.visible = true; renderer.render(scene, camera); this.root.visible = this._prevRootVisible; } catch (_) {}
      // detach the props from the warm group — the prepared holders stay cached (unchanged transforms) for play()
      for (const h of holders) { if (h) warm.remove(h); }
      if (warm.parent) warm.parent.remove(warm);
      this._warmGroup = null;
      return Promise.resolve(true);
    } catch (_) { return Promise.resolve(false); }
  }

  _ensureSpinShellTpl() {
    if (this._spinShellTpl !== null) return this._spinShellTpl;
    try {
      const grp = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#ffd77a'), metalness: 0.85, roughness: 0.3, emissive: new THREE.Color('#ffd77a'), emissiveIntensity: 0.35 });
      const red = new THREE.MeshStandardMaterial({ color: 0xb72028, metalness: 0.3, roughness: 0.5 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.064, 14), mat);
      const brass = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.0185, 0.02, 14), red);
      brass.position.y = -0.032;
      grp.add(body); grp.add(brass);
      this._spinShellTpl = grp;
    } catch (_) { this._spinShellTpl = null; }
    return this._spinShellTpl;
  }

  play(key, { skinned = false } = {}) {
    const spec = itemMotionSpec(key);
    if (!spec) return null;
    const raw = this.getModel(key, skinned);
    if (!raw) return null;
    // clear previous prop (the prepared holder stays cached for the next use)
    if (this.active && this.active.prop) this.root.remove(this.active.prop);
    const prop = this.preload(key, skinned, raw);
    if (!prop) return null;
    if (prop.parent) prop.parent.remove(prop);
    prop.visible = true;
    this.root.add(prop);
    this.root.visible = true;
    const dur = skinned ? spec.skinDur : spec.dur;
    const sig = `${key}:${skinned ? 'skin' : 'default'}:${Date.now()}`;
    this.active = { key, skinned, t: 0, dur, spec, prop, sig, evIdx: { sfx: 0, fx: 0 }, ended: false };
    this._glowLevel = 0.9; this._glowTarget = 0.9;
    this._kick = 0; this._targetColor.set('#ffe2b0'); this._glowColor.set('#ffe2b0');
    this._applyPose(0);
    return this.info();
  }

  stop() {
    if (this.active && this.active.prop) this.root.remove(this.active.prop);
    this.active = null;
    this.root.visible = false;
    this._glowTarget = 0; this._overlayLevel = 0; if (this._overlay) this._overlay.style.opacity = '0';
  }

  _applyPose(p) {
    const a = this.active;
    if (!a) return;
    const o = this._poseOut || (this._poseOut = { x: 0, y: 0, z: -0.5, rx: 0, ry: 0, rz: 0, s: 1 });
    a.spec.pose(p, a.skinned, this.time, o);
    this.root.position.set(o.x, o.y, o.z);
    this.root.rotation.set(o.rx, o.ry, o.rz);
    this.root.scale.setScalar(o.s);
  }

  // tiny Kenney spark sprites (2~4 only, short-lived, small) — used sparingly for saw / inverter (#35670)
  spawnSpriteBurst(name, count, color, size, speed) {
    const tex = spriteTexture(name);
    if (!tex) return;
    const col = new THREE.Color(color || '#ffc27a');
    const n = Math.max(1, Math.min(5, count || 2));
    for (let i = 0; i < n; i++) {
      const mat = new THREE.SpriteMaterial({ map: tex, color: col, transparent: true, opacity: 0.9, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, toneMapped: false, rotation: (Math.random() - 0.5) * 2.2 });
      const sp = new THREE.Sprite(mat);
      const sz = (size || 0.024) * (0.8 + Math.random() * 0.5);
      sp.scale.set(sz, sz * (1.0 + Math.random() * 0.9), 1);
      sp.position.set((Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.03, 0.0);
      sp.renderOrder = 30;
      this.root.add(sp);
      const v = (speed || 0.4) * (0.75 + Math.random() * 0.5);
      const ang = -0.9 + Math.random() * 1.8;
      const vel = new THREE.Vector3(Math.sin(ang) * v * 0.55, Math.cos(ang) * v * 0.5 + 0.08, -0.05);
      this.sprites.push({ sp, vel, age: 0, life: 0.18 + Math.random() * 0.2, size: sz, aspect: sp.scale.y / sz });
    }
  }

  // one restrained Kenney flare / electric trace sprite (magnifier gold rim glint · inverter arc)
  spawnFlare(name, color, size, dur, pos, grow) {
    const tex = spriteTexture(name);
    if (!tex) return;
    const mat = new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(color || '#ffe9b8'), transparent: true, opacity: 0, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, toneMapped: false, rotation: (Math.random() - 0.5) * 0.6 });
    const sp = new THREE.Sprite(mat);
    const sz = size || 0.16;
    sp.scale.set(sz * 0.72, sz * 0.72, 1);
    sp.position.set((pos && pos[0]) || 0, (pos && pos[1]) || 0, (pos && pos[2]) || 0);
    sp.renderOrder = 29;
    this.root.add(sp);
    this.sprites.push({ sp, flare: true, age: 0, life: Math.max(0.1, dur || 0.25), size: sz, grow: grow || 1.3, alpha: 0.85 });
  }

  spawnSpinShell(color = '#ffd77a') {
    const tpl = this._ensureSpinShellTpl();
    if (!tpl) return;
    const grp = tpl.clone(true);
    grp.position.set(0.06, 0.06, 0.06);
    grp.renderOrder = 29;
    this.root.add(grp);
    this.shells.push({ grp, age: 0, life: 0.75, vel: new THREE.Vector3(0.7, 1.1, 0.9) });
  }

  flash(color, a, dur = 0.4) {
    this._overlayColor = color || '#ffffff';
    this._flash = { a: (a || 0.2) * 0.55, t: 0, dur: Math.max(0.12, dur) };
  }

  update(dt) {
    this.time += dt;
    const a = this.active;
    if (a) {
      a.t = Math.min(a.dur, a.t + dt);
      const p = a.t / a.dur;
      this._applyPose(p);
      // dispatch sfx events once
      const list = a.skinned ? a.spec.sfx.s : a.spec.sfx.d;
      while (a.evIdx.sfx < list.length && p >= list[a.evIdx.sfx][0]) {
        try { this.onSfx(list[a.evIdx.sfx][1]); } catch (_) {}
        a.evIdx.sfx += 1;
      }
      const fx = a.skinned ? a.spec.fx.s : a.spec.fx.d;
      while (a.evIdx.fx < fx.length && p >= fx[a.evIdx.fx].t) {
        const f = fx[a.evIdx.fx++];
        try {
          if (f.type === 'glow') { this._kick = Math.max(this._kick, f.boost || 1); this._targetColor.set(f.color || '#ffe2b0'); }
          else if (f.type === 'spark') this.spawnSpriteBurst(f.name, f.count, f.color, f.size, f.speed);
          else if (f.type === 'flare') this.spawnFlare(f.name, f.color, f.size, f.dur, f.pos, f.grow);
          else if (f.type === 'flash') this.flash(f.color, f.a, f.dur);
          else if (f.type === 'eject') this.spawnSpinShell(f.color);
        } catch (_) {}
      }
      // prop glow light: soft key light + short local colour kick (3D lighting only — no flat rings/dots)
      this._glowLevel += (this._glowTarget - this._glowLevel) * Math.min(1, dt * 8);
      this._kick *= Math.pow(0.012, dt * 1.5);
      if (this._kick < 0.04) this._targetColor.lerp(this._baseColor, Math.min(1, dt * 4));
      this._glowColor.lerp(this._targetColor, Math.min(1, dt * 11));
      if (this.light) {
        this.light.color.copy(this._glowColor);
        this.light.intensity = (a.skinned ? 0.46 : 0.4) * (0.55 + 0.45 * Math.sin(p * Math.PI)) * (1 + this._kick * 1.0);
      }
      if (a.t >= a.dur) {
        if (a.prop) this.root.remove(a.prop);
        this.active = null;
        this.root.visible = false;
        try { this.onDone(a.key, a.skinned); } catch (_) {}
      }
    } else if (this.light) {
      this.light.intensity *= Math.pow(0.02, dt);
    }
    // Kenney spark / flare sprites
    for (let i = this.sprites.length - 1; i >= 0; i--) {
      const s = this.sprites[i];
      s.age += dt;
      const k = s.age / s.life;
      if (k >= 1) { if (s.sp.parent) s.sp.parent.remove(s.sp); s.sp.material.dispose(); this.sprites.splice(i, 1); continue; }
      if (s.flare) {
        const e = easeOut(k);
        const sc = s.size * lerp(0.72, s.grow, e);
        s.sp.scale.set(sc, sc, 1);
        s.sp.material.opacity = Math.sin(Math.min(1, k) * Math.PI) * s.alpha;
      } else {
        if (s.vel) { s.vel.y -= 2.0 * dt; s.sp.position.addScaledVector(s.vel, dt); }
        s.sp.material.opacity = (1 - k) * 0.85;
        const sc = s.size * (1 - 0.4 * k);
        s.sp.scale.set(sc, sc * s.aspect, 1);
      }
    }
    // spinning ejected shell token (drink skin)
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.age += dt;
      const k = s.age / s.life;
      if (k >= 1) { if (s.grp.parent) s.grp.parent.remove(s.grp); this.shells.splice(i, 1); continue; }
      s.vel.y -= 2.2 * dt;
      s.grp.position.addScaledVector(s.vel, dt);
      s.grp.rotation.x += dt * 16; s.grp.rotation.z += dt * 9;
      const sc = 1 - Math.pow(k, 3) * 0.35;
      s.grp.scale.setScalar(sc);
    }
    // overlay flash
    if (this._overlay) {
      if (this._flash) {
        this._flash.t += dt;
        const k = this._flash.t / this._flash.dur;
        if (k >= 1) { this._flash = null; this._overlayLevel = 0; }
        else {
          this._overlayLevel = this._flash.a * Math.sin(k * Math.PI) * (1 - k * 0.35);
          this._overlay.style.background = this._overlayColor;
        }
      } else if (this._overlayLevel > 0.001) {
        this._overlayLevel *= Math.pow(0.03, dt);
      } else this._overlayLevel = 0;
      this._overlay.style.opacity = String(Math.round(this._overlayLevel * 1000) / 1000);
    }
  }

  dispose() {
    this.stop();
    for (const s of this.sprites) { if (s.sp.parent) s.sp.parent.remove(s.sp); s.sp.material.dispose(); }
    for (const s of this.shells) { if (s.grp.parent) s.grp.parent.remove(s.grp); }
    this.sprites = []; this.shells = [];
    if (this._overlay && this._overlay.parentNode) this._overlay.parentNode.removeChild(this._overlay);
    if (this.root.parent) this.root.parent.remove(this.root);
  }
}

// Map SFX event names → audio engine calls (all real CC0 recordings via _playFoley; zero oscillators).
export function playItemMotionSfx(audio, name) {
  if (!audio) return;
  try {
    switch (name) {
      case 'lens': audio._playFoley('lens', { vol: 0.55 }); audio._playFoley('mag_click', { vol: 0.5, delay: 0.03, dur: 0.12 }); break;
      case 'mag_click': audio._playFoley('mag_click', { vol: 0.55, rate: 1.2, dur: 0.12 }); break;
      case 'saw': audio._playFoley('saw', { vol: 0.62 }); audio._playFoley('saw_cut', { vol: 0.5, delay: 0.04 }); break;
      case 'tool_scrape': audio._playFoley('tool_scrape', { vol: 0.46, rate: 1.12, dur: 0.22 }); break;
      case 'metal_hit': audio._playFoley('metal_hit', { vol: 0.5, rate: 1.3 }); break;
      case 'phone_beep': audio._playFoley('phone_beep', { vol: 0.8, dur: 0.14 }); break;
      case 'mech_click': audio._playFoley('mech_click1', { vol: 0.6 }); break;
      case 'buzz': audio._playFoley('mech_rattle', { vol: 0.4, rate: 1.4, dur: 0.16 }); break;
      case 'medkit': audio._playFoley('medkit', { vol: 0.45 }); break;
      case 'heal_charge': audio._playFoley('heal_charge', { vol: 0.55 }); break;
      case 'heal_powerup': audio._playFoley('heal_powerup', { vol: 0.55 }); break;
      case 'can_open': audio._playFoley('can_open', { vol: 0.85 }); break;
      case 'can_fizz': audio._playFoley('can_fizz', { vol: 0.5 }); break;
      case 'can_gulp': audio._playFoley('can_gulp', { vol: 0.6 }); break;
      case 'rattle': audio._playFoley('mech_rattle', { vol: 0.42, rate: 1.15, dur: 0.14 }); break;
      case 'shell_spin': audio._playFoley('shell_chamber', { vol: 0.55, rate: 1.25 }); break;
      case 'cuffs': audio._playFoley(Math.random() < 0.5 ? 'cuffs' : 'cuffs_2', { vol: 0.62 }); break;
      case 'cuffs_lock': audio._playFoley('cuffs_lock', { vol: 0.85 }); break;
      case 'cuffs_2': audio._playFoley('cuffs_2', { vol: 0.6, delay: 0.02 }); break;
      case 'chip_clink': audio._playFoley('chip_clink', { vol: 0.55 }); break;
      case 'steal': audio._playFoley('steal', { vol: 0.6, delay: 0.03 }); break;
      case 'switch_click': audio._playFoley('switch_click', { vol: 0.9 }); break;
      case 'invert': audio._playFoley('invert', { vol: 0.55, delay: 0.03 }); break;
      case 'zap': audio._playFoley('zap', { vol: 0.6, rate: 1.1 }); audio._playFoley('defib_spark', { vol: 0.5, delay: 0.02 }); break;
      case 'jammer': audio.jammer(); break;
      case 'mech_clunk': audio._playFoley(Math.random() < 0.5 ? 'mech_clunk1' : 'mech_clunk2', { vol: 0.62 }); break;
      default: break;
    }
  } catch (_) {}
}
