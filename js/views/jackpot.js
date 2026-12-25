// BLUFF CLUB v3.4 — DAILY JACKPOT 777: 3D vintage slot machine (doomsentinel · Vintage Slot Machine, CC BY)
//   · articulated metal lever → 3 cylindrical reel drums (7 · 다이아 · 해골 · BAR · 탄피 · 칩) → tension stop → win flash
//   · free spin 1/day (00:00 KST) → free-spin tickets → 10,000 chips per extra spin
//   · 12-tier paytable (+ loss ceiling) · prize table modal · admin-only [다시 돌려보기] (never in public notes)
//   · 100% real CC0 recordings (audio.js jackpot*) — zero oscillators

import * as THREE from '../../assets/vendor/three.module.js';
import { GLTFLoader } from '../../assets/vendor/GLTFLoader.js';
import { icon } from '../core/icons.js?v=3.5.4';
import { esc, fmt, createScope, animateNumber } from '../core/util.js?v=3.5.4';
import { openModal, toast } from '../core/ui.js?v=3.5.4';
import { detectQuality, secondaryDprCap } from '../game3d/quality.js?v=3.5.4';
import { disposeHomeStage } from '../game3d/home.js?v=3.5.4';
import { shopItem } from '../core/shop.js?v=3.5.4';
import {
  SPIN_COST, LOSS_CEILING, SYMBOLS, SYMBOL_IDS, PAYTABLE, TIER_BY_ID,
  spinReels, evaluateReels, paytableWithOdds, fmtProb, expectedReturn, evPercent, applyTierBonus, tierProbability,
} from '../core/jackpot.js?v=3.5.4';

const SLOT_URL = new URL('../../assets/3d/slot_machine.glb', import.meta.url).href;
const MODEL_SCALE = 2.35 / 774.95; // normalized machine height 2.35 m
const MACHINE_Y = 1.2;

// geometry tuned against screenshots of the CC BY model (front window + right-side lever)
const WIN = { x: -0.112, y: MACHINE_Y + 0.288, z: 0.56, w: 0.60, h: 0.46 }; // reel window on the front plate
const PITCH = 0.192;
const DRUM_R = 0.15;
const DRUM_W = 0.176;
const DRUM_Z = WIN.z - 0.19;
const PANE_W = 0.176;
const PANE_H = 0.18; // ≈ one symbol cell arc (2πr/6 = 0.157) → classic single-symbol reel window
const FRAME_W = 0.615;
const FRAME_H = 0.34;
const LEVER_PIVOT = { x: 0.60, y: MACHINE_Y + 0.03, z: 0.24 };

// v3.4.5 (#38790): reel timeline locked to the user-supplied jackpot track (slot_jackpot_user.mp3 · 5.25 s · burst peak 3.90 s).
// lever → reel 1 (1.78 s) → reel 2 (2.63 s) → reel 3 lands ON the 3.90 s burst → result modal ≈4.1 s under the payout fanfare (ends 5.25 s).
// Loss: the jingle is faded out just before 3.90 s so the jackpot burst never plays on a non-winning spin.
const SPIN_SYNC = {
  r0: { delay: 0.18, dur: 1.60 }, // stop 1.78 s
  r1: { delay: 0.28, dur: 2.35 }, // stop 2.63 s
  r2: { delay: 0.40, dur: 3.50 }, // stop 3.90 s == audio burst peak
  burstAt: 3.90,
  lossFadeAtMs: 3640, // fade starts 0.26 s before the burst → silent by 3.90 s
  lossFade: 0.26,
  userVol: 0.62,
};
export const JACKPOT_SPIN_SYNC = SPIN_SYNC; // QA hook

const SYM_STYLE = {
  seven:   { bg1: '#3a0707', bg2: '#160202', fg: '#ff3b30', accent: '#ffd56b', face: '#ff2d23', edge: '#ffd56b' },
  diamond: { bg1: '#062a3a', bg2: '#02101a', fg: '#66e6ff', accent: '#c9f7ff', face: '#39c9f2', edge: '#cfeeff' },
  skull:   { bg1: '#1c1c22', bg2: '#07070a', fg: '#f2efe6', accent: '#d0c8b4', face: '#e9e4d6', edge: '#8f8a7c' },
  bar:     { bg1: '#3a2407', bg2: '#180d02', fg: '#ffd05a', accent: '#fff0b8', face: '#ffcb52', edge: '#fff0b8' },
  shell:   { bg1: '#3a0d12', bg2: '#180305', fg: '#ff6b5e', accent: '#ffd0c8', face: '#d9372c', edge: '#ffd0c8' },
  chip:    { bg1: '#0b2d1c', bg2: '#03120b', fg: '#5cf2a2', accent: '#d2ffe4', face: '#39d988', edge: '#d2ffe4' },
};

/* ------------------------------------------------------------------ symbol strip texture (6 cells · v3.4.5 hi-res remaster) */
// v3.4.5 (#38851): reels redrawn at 2× (512 px cells · 3072×512 strip) as dark vintage-metal casino emblems —
// brushed ivory-steel strip, cylinder bevel shading, brass separators, corner rivets and 6 embossed symbols.
const REEL_CELL = 512;

function _rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function _lg(g, x0, y0, x1, y1, stops) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const s of stops) gr.addColorStop(s[0], s[1]);
  return gr;
}
function _rg(g, cx, cy, r0, r1, stops) {
  const gr = g.createRadialGradient(cx, cy, r0, cx, cy, r1);
  for (const s of stops) gr.addColorStop(s[0], s[1]);
  return gr;
}
function _star4(g, cx, cy, r, col) {
  g.save(); g.fillStyle = col;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.22;
    const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath(); g.fill(); g.restore();
}
function _rivet(g, px, py, r) {
  g.fillStyle = _rg(g, px - r * 0.3, py - r * 0.3, r * 0.1, r * 1.3, [[0, '#fff2cc'], [0.45, '#b28b48'], [1, '#2a1d0a']]);
  g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = Math.max(1, r * 0.2); g.stroke();
}

function _reelBackdrop(g, x, y, S) {
  const cx = x + S / 2, cy = y + S / 2;
  g.save();
  g.beginPath(); g.rect(x, y, S, S); g.clip();
  // 1) vintage brushed ivory-steel strip — cylindrical shading along the circumference (local y)
  g.fillStyle = _lg(g, x, y, x, y + S, [
    [0.00, '#070605'], [0.08, '#1d1813'], [0.22, '#3b332a'], [0.38, '#584d3e'],
    [0.50, '#6a5d4a'], [0.62, '#554a3b'], [0.78, '#372f26'], [0.92, '#191511'], [1.00, '#060504'],
  ]);
  g.fillRect(x, y, S, S);
  // 2) fine horizontal brushing (along the drum axis = local x)
  g.save();
  g.globalAlpha = 0.055; g.strokeStyle = '#fff3d6'; g.lineWidth = Math.max(1, S * 0.0022);
  for (let k = 0; k < 90; k++) {
    const yy = y + ((k * 0.6180339) % 1) * S;
    const ox = Math.sin(k * 12.9898) * S * 0.14;
    g.beginPath(); g.moveTo(x - S * 0.1 + ox, yy); g.lineTo(x + S * 1.1 + ox, yy); g.stroke();
  }
  g.globalAlpha = 0.10; g.strokeStyle = '#000';
  for (let k = 0; k < 45; k++) {
    const yy = y + ((k * 0.381966) % 1) * S;
    g.beginPath(); g.moveTo(x, yy); g.lineTo(x + S, yy); g.stroke();
  }
  g.restore();
  // 3) micro scratches
  g.save(); g.lineCap = 'round';
  for (let k = 0; k < 14; k++) {
    const sx = x + (((k * 97) % 100) / 100) * S, sy = y + (((k * 53 + 17) % 100) / 100) * S;
    const dx = (Math.sin(k * 7.1) * 0.10 + 0.05) * S, dy = (Math.cos(k * 3.7) * 0.05) * S;
    g.strokeStyle = k % 2 ? 'rgba(255,240,205,0.09)' : 'rgba(0,0,0,0.16)';
    g.lineWidth = S * 0.0035;
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + dx, sy + dy); g.stroke();
  }
  g.restore();
  // 4) drum-axis vignette (local x ends) — curved cylinder falloff left/right
  g.fillStyle = _lg(g, x, 0, x + S, 0, [
    [0.00, 'rgba(0,0,0,0.78)'], [0.12, 'rgba(0,0,0,0.30)'], [0.26, 'rgba(0,0,0,0)'],
    [0.74, 'rgba(0,0,0,0)'], [0.88, 'rgba(0,0,0,0.30)'], [1.00, 'rgba(0,0,0,0.78)'],
  ]);
  g.fillRect(x, y, S, S);
  // 5) top/bottom dark rim (local y edges) — cylinder depth + window lip shadow
  g.fillStyle = _lg(g, x, y, x, y + S, [
    [0.00, 'rgba(0,0,0,0.85)'], [0.05, 'rgba(0,0,0,0.35)'], [0.11, 'rgba(0,0,0,0)'],
    [0.89, 'rgba(0,0,0,0)'], [0.95, 'rgba(0,0,0,0.35)'], [1.00, 'rgba(0,0,0,0.85)'],
  ]);
  g.fillRect(x, y, S, S);
  // 6) inset beveled plate
  const pad = S * 0.085, pr = S * 0.075;
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = S * 0.05; g.shadowOffsetY = S * 0.014;
  g.fillStyle = _lg(g, x, y + pad, x, y + S - pad, [
    [0.0, 'rgba(16,13,10,0.55)'], [0.22, 'rgba(16,13,10,0.20)'], [0.5, 'rgba(16,13,10,0.05)'],
    [0.78, 'rgba(16,13,10,0.20)'], [1.0, 'rgba(16,13,10,0.55)'],
  ]);
  _rr(g, x + pad, y + pad, S - pad * 2, S - pad * 2, pr); g.fill();
  g.restore();
  // bevel edges: bright gold-ivory top, dark bottom
  g.lineWidth = S * 0.014; g.strokeStyle = 'rgba(255,232,180,0.22)';
  _rr(g, x + pad, y + pad, S - pad * 2, S - pad * 2, pr); g.stroke();
  g.lineWidth = S * 0.008; g.strokeStyle = 'rgba(0,0,0,0.62)';
  _rr(g, x + pad + S * 0.012, y + pad + S * 0.012, S - pad * 2 - S * 0.024, S - pad * 2 - S * 0.024, pr * 0.86); g.stroke();
  // subtle inner radial glow behind the emblem
  g.fillStyle = _rg(g, cx, cy, S * 0.04, S * 0.44, [[0, 'rgba(255,226,160,0.13)'], [0.6, 'rgba(255,200,110,0.04)'], [1, 'rgba(0,0,0,0)']]);
  g.fillRect(x + pad, y + pad, S - pad * 2, S - pad * 2);
  // 7) brass separators at the cell boundaries (local y top/bottom) + hairline shadow
  const brass = _lg(g, x, y, x + S, y, [
    [0.00, '#3a2a10'], [0.18, '#9c7735'], [0.42, '#ffe8ab'], [0.58, '#e2b766'], [0.82, '#8d6a2c'], [1.00, '#33240e'],
  ]);
  g.fillStyle = brass; g.fillRect(x, y, S, S * 0.020); g.fillRect(x, y + S * 0.980, S, S * 0.020);
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x, y + S * 0.020, S, S * 0.008); g.fillRect(x, y + S * 0.972, S, S * 0.008);
  g.fillStyle = 'rgba(255,240,200,0.16)'; g.fillRect(x, y + S * 0.028, S, S * 0.004); g.fillRect(x, y + S * 0.968, S, S * 0.004);
  // 8) corner rivets
  for (const p of [[x + pad * 0.56, y + pad * 0.56], [x + S - pad * 0.56, y + pad * 0.56], [x + pad * 0.56, y + S - pad * 0.56], [x + S - pad * 0.56, y + S - pad * 0.56]]) {
    _rivet(g, p[0], p[1], S * 0.021);
  }
  g.restore();
}

/* ---------- 6 embossed symbols ---------- */
function _symSeven(g, cx, cy, S) {
  const fs = S * 0.66;
  g.save();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.font = `900 ${fs}px "Arial Black", Impact, "Helvetica Neue", sans-serif`;
  // deep crimson outer glow + dark rim
  g.shadowColor = 'rgba(255,40,20,0.85)'; g.shadowBlur = S * 0.14;
  g.lineWidth = S * 0.095; g.strokeStyle = '#1c0503'; g.strokeText('7', cx, cy + S * 0.045);
  // gold bevel band
  g.shadowBlur = S * 0.055; g.shadowColor = 'rgba(255,170,60,0.6)';
  g.lineWidth = S * 0.062; g.strokeStyle = _lg(g, cx, cy - fs * 0.5, cx, cy + fs * 0.5, [[0, '#fff6cf'], [0.35, '#ffd35c'], [0.62, '#c98a22'], [1, '#6d3c09']]);
  g.strokeText('7', cx, cy + S * 0.045);
  // crimson inner face with glossy top
  g.shadowBlur = 0;
  g.fillStyle = _lg(g, cx, cy - fs * 0.5, cx, cy + fs * 0.5, [[0, '#ffe3c6'], [0.20, '#ff6d42'], [0.48, '#e21d16'], [0.78, '#a10e09'], [1, '#670705']]);
  g.fillText('7', cx, cy + S * 0.045);
  // sharp specular highlight on the top bar
  g.globalAlpha = 0.55; g.fillStyle = '#fff4e0';
  g.beginPath(); g.ellipse(cx - S * 0.10, cy - S * 0.205, S * 0.105, S * 0.022, -0.10, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 1;
  _star4(g, cx + S * 0.205, cy - S * 0.185, S * 0.062, 'rgba(255,240,200,0.9)');
  _star4(g, cx - S * 0.20, cy + S * 0.19, S * 0.036, 'rgba(255,220,150,0.75)');
  g.restore();
}

function _symDiamond(g, cx, cy, S) {
  const R = S * 0.285, W = R * 0.86;
  const topY = cy - R, girdY = cy - R * 0.28, botY = cy + R;
  const path = () => {
    g.beginPath();
    g.moveTo(cx - W * 0.52, topY); g.lineTo(cx + W * 0.52, topY);
    g.lineTo(cx + W, girdY); g.lineTo(cx, botY); g.lineTo(cx - W, girdY); g.closePath();
  };
  g.save();
  g.shadowColor = 'rgba(90,210,255,0.75)'; g.shadowBlur = S * 0.10;
  path(); g.fillStyle = _lg(g, cx - W, topY, cx + W, botY, [[0, '#eafcff'], [0.30, '#8fe6ff'], [0.55, '#3db9ef'], [0.80, '#1367a8'], [1, '#072b4d']]); g.fill();
  g.shadowBlur = 0;
  path(); g.lineWidth = S * 0.030; g.strokeStyle = '#04121f'; g.stroke();
  path(); g.lineWidth = S * 0.013; g.strokeStyle = _lg(g, cx - W, topY, cx + W, botY, [[0, '#ffffff'], [0.5, '#9ad8f5'], [1, '#1b4e78']]); g.stroke();
  // facets
  const tableL = cx - W * 0.44, tableR = cx + W * 0.44, tableY = topY + R * 0.30;
  g.save(); path(); g.clip();
  g.fillStyle = _lg(g, tableL, topY, tableR, tableY, [[0, '#ffffff'], [0.5, '#d6f6ff'], [1, '#8fd8f7']]);
  g.beginPath(); g.moveTo(tableL, tableY); g.lineTo(cx - W * 0.40, topY + R * 0.06); g.lineTo(cx + W * 0.40, topY + R * 0.06); g.lineTo(tableR, tableY); g.closePath(); g.fill();
  g.fillStyle = _lg(g, cx - W, girdY, cx, topY, [[0, '#0f5d96'], [0.5, '#58c6f4'], [1, '#e9fbff']]);
  g.beginPath(); g.moveTo(cx - W, girdY); g.lineTo(cx - W * 0.44, topY); g.lineTo(tableL, tableY); g.closePath(); g.fill();
  g.fillStyle = _lg(g, cx + W, girdY, cx, topY, [[0, '#0a4474'], [0.6, '#3aa6e0'], [1, '#cdf3ff']]);
  g.beginPath(); g.moveTo(cx + W, girdY); g.lineTo(cx + W * 0.44, topY); g.lineTo(tableR, tableY); g.closePath(); g.fill();
  g.fillStyle = _lg(g, cx - W, girdY, cx, botY, [[0, '#dff8ff'], [0.4, '#4bb9ea'], [1, '#0a3a66']]);
  g.beginPath(); g.moveTo(cx - W, girdY); g.lineTo(tableL, tableY); g.lineTo(cx, botY); g.closePath(); g.fill();
  g.fillStyle = _lg(g, cx, girdY, cx + W, botY, [[0, '#8fdcf8'], [0.5, '#1e79b8'], [1, '#06223d']]);
  g.beginPath(); g.moveTo(cx + W, girdY); g.lineTo(tableR, tableY); g.lineTo(cx, botY); g.closePath(); g.fill();
  g.fillStyle = _lg(g, cx, tableY, cx, botY, [[0, '#ffffff'], [0.45, '#a9e8fc'], [1, '#2591cf']]);
  g.beginPath(); g.moveTo(tableL, tableY); g.lineTo(tableR, tableY); g.lineTo(cx, botY); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.30)';
  g.beginPath(); g.moveTo(tableL, tableY); g.lineTo(cx, botY); g.lineTo(cx + W * 0.12, tableY); g.closePath(); g.fill();
  g.restore();
  // facet edges
  g.strokeStyle = 'rgba(255,255,255,0.65)'; g.lineWidth = S * 0.007;
  g.beginPath();
  g.moveTo(tableL, tableY); g.lineTo(tableR, tableY);
  g.moveTo(cx - W, girdY); g.lineTo(tableL, tableY); g.lineTo(cx, botY); g.lineTo(tableR, tableY); g.lineTo(cx + W, girdY);
  g.moveTo(cx, botY); g.lineTo(cx, tableY);
  g.stroke();
  // steel prongs gripping the stone
  for (const p of [[cx - W, girdY, 0.5], [cx + W, girdY, -0.5], [cx - W * 0.44, topY, 0.15], [cx + W * 0.44, topY, -0.15]]) {
    g.save(); g.translate(p[0], p[1]); g.rotate(p[2]);
    g.fillStyle = _lg(g, -S * 0.03, -S * 0.02, S * 0.03, S * 0.02, [[0, '#f7f3e8'], [0.5, '#a89a7c'], [1, '#3b3122']]);
    g.beginPath(); g.ellipse(0, 0, S * 0.044, S * 0.024, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = S * 0.006; g.stroke();
    g.restore();
  }
  _star4(g, cx - W * 0.26, topY + R * 0.16, S * 0.085, 'rgba(255,255,255,0.95)');
  _star4(g, cx + W * 0.42, cy + R * 0.12, S * 0.040, 'rgba(210,245,255,0.85)');
  g.restore();
}

// v3.5 (#39042) — SKULL cell redrawn: sharp, heavy underground-buckshot skull — angular cranium & cheekbones,
// long tapered jaw, deep angular eye sockets (faint abyss ember glow, no round cartoon eyes), inverted-triangle
// nasal bone, fine hairline cracks and antique brass / ivory metal shading. (3072×512 strip unchanged)
function _symSkull(g, cx, cy, S) {
  const r = S * 0.245;
  const skull = () => {
    g.beginPath();
    g.moveTo(cx - r * 0.90, cy - r * 0.26);        // left temple
    g.lineTo(cx - r * 0.78, cy - r * 0.82);        // left cranium corner
    g.lineTo(cx - r * 0.28, cy - r * 1.05);
    g.lineTo(cx + r * 0.28, cy - r * 1.05);
    g.lineTo(cx + r * 0.78, cy - r * 0.82);
    g.lineTo(cx + r * 0.90, cy - r * 0.26);
    g.lineTo(cx + r * 0.83, cy + r * 0.02);        // temple → cheekbone
    g.lineTo(cx + r * 1.00, cy + r * 0.25);        // right zygomatic spike (각진 광대뼈)
    g.lineTo(cx + r * 0.68, cy + r * 0.43);
    g.lineTo(cx + r * 0.57, cy + r * 0.86);        // long tapered jaw
    g.lineTo(cx + r * 0.44, cy + r * 1.09);
    g.lineTo(cx - r * 0.44, cy + r * 1.09);
    g.lineTo(cx - r * 0.57, cy + r * 0.86);
    g.lineTo(cx - r * 0.68, cy + r * 0.43);
    g.lineTo(cx - r * 1.00, cy + r * 0.25);
    g.lineTo(cx - r * 0.83, cy + r * 0.02);
    g.closePath();
  };
  g.save();
  g.shadowColor = 'rgba(255,198,104,0.45)'; g.shadowBlur = S * 0.075;
  skull();
  g.fillStyle = _lg(g, cx - r, cy - r, cx + r, cy + r, [[0, '#f4e7c5'], [0.24, '#dcc796'], [0.50, '#ab8e58'], [0.76, '#715a32'], [1, '#33260f']]);
  g.fill();
  g.shadowBlur = 0;
  skull(); g.lineWidth = S * 0.030; g.strokeStyle = '#0d0b07'; g.stroke();
  skull(); g.lineWidth = S * 0.010; g.strokeStyle = 'rgba(255,236,180,0.42)'; g.stroke();

  // ---- inside the bone: antique metal shading, ridges, cracks, sockets ----
  g.save(); skull(); g.clip();
  // top-left ivory sheen · bottom antique brass shadow
  g.fillStyle = _rg(g, cx - r * 0.34, cy - r * 0.58, r * 0.05, r * 1.0, [[0, 'rgba(255,248,220,0.44)'], [0.45, 'rgba(255,231,172,0.10)'], [1, 'rgba(0,0,0,0)']]);
  g.fillRect(cx - r * 1.2, cy - r * 1.2, r * 2.4, r * 2.4);
  g.fillStyle = _lg(g, 0, cy + r * 0.30, 0, cy + r * 1.10, [[0, 'rgba(0,0,0,0)'], [0.55, 'rgba(28,18,6,0.34)'], [1, 'rgba(12,8,2,0.72)']]);
  g.fillRect(cx - r * 1.2, cy + r * 0.30, r * 2.4, r * 0.9);
  // brushed steel-ivory band across the forehead
  g.fillStyle = _lg(g, 0, cy - r * 0.86, 0, cy - r * 0.30, [[0, 'rgba(255,252,238,0.34)'], [0.5, 'rgba(255,244,214,0.06)'], [1, 'rgba(0,0,0,0)']]);
  g.beginPath(); g.moveTo(cx - r * 0.72, cy - r * 0.86); g.lineTo(cx + r * 0.72, cy - r * 0.86); g.lineTo(cx + r * 0.80, cy - r * 0.34); g.lineTo(cx - r * 0.80, cy - r * 0.34); g.closePath(); g.fill();
  // brow ridge — hard angular shelf over both sockets
  g.strokeStyle = 'rgba(22,15,6,0.72)'; g.lineWidth = S * 0.014; g.lineJoin = 'miter'; g.lineCap = 'butt';
  g.beginPath();
  g.moveTo(cx - r * 0.80, cy - r * 0.30); g.lineTo(cx - r * 0.34, cy - r * 0.40); g.lineTo(cx - r * 0.06, cy - r * 0.24);
  g.moveTo(cx + r * 0.80, cy - r * 0.30); g.lineTo(cx + r * 0.34, cy - r * 0.40); g.lineTo(cx + r * 0.06, cy - r * 0.24);
  g.stroke();
  g.strokeStyle = 'rgba(255,240,198,0.34)'; g.lineWidth = S * 0.007;
  g.beginPath();
  g.moveTo(cx - r * 0.78, cy - r * 0.36); g.lineTo(cx - r * 0.34, cy - r * 0.46); g.lineTo(cx - r * 0.07, cy - r * 0.30);
  g.moveTo(cx + r * 0.78, cy - r * 0.36); g.lineTo(cx + r * 0.34, cy - r * 0.46); g.lineTo(cx + r * 0.07, cy - r * 0.30);
  g.stroke();
  // cheekbone ridge lines + hollow shading under each socket
  for (const sx of [-1, 1]) {
    g.fillStyle = _lg(g, cx + sx * r * 0.30, cy, cx + sx * r * 1.0, cy + r * 0.34, [[0, 'rgba(0,0,0,0)'], [0.6, 'rgba(18,12,4,0.34)'], [1, 'rgba(10,7,2,0.60)']]);
    g.beginPath(); g.moveTo(cx + sx * r * 0.24, cy + r * 0.02); g.lineTo(cx + sx * r * 0.98, cy + r * 0.24); g.lineTo(cx + sx * r * 0.66, cy + r * 0.42); g.lineTo(cx + sx * r * 0.34, cy + r * 0.26); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,236,188,0.30)'; g.lineWidth = S * 0.007;
    g.beginPath(); g.moveTo(cx + sx * r * 0.88, cy + r * 0.16); g.lineTo(cx + sx * r * 1.00, cy + r * 0.25); g.lineTo(cx + sx * r * 0.68, cy + r * 0.42); g.stroke();
  }
  // hairline cracks across the cranium and cheek
  g.strokeStyle = 'rgba(24,16,7,0.72)'; g.lineWidth = S * 0.008; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(cx + r * 0.30, cy - r * 0.98); g.lineTo(cx + r * 0.44, cy - r * 0.68); g.lineTo(cx + r * 0.33, cy - r * 0.52); g.lineTo(cx + r * 0.47, cy - r * 0.36); g.lineTo(cx + r * 0.42, cy - r * 0.26); g.stroke();
  g.beginPath(); g.moveTo(cx + r * 0.47, cy - r * 0.36); g.lineTo(cx + r * 0.60, cy - r * 0.40); g.stroke();
  g.beginPath(); g.moveTo(cx - r * 0.58, cy - r * 0.94); g.lineTo(cx - r * 0.48, cy - r * 0.72); g.lineTo(cx - r * 0.56, cy - r * 0.60); g.stroke();
  g.beginPath(); g.moveTo(cx - r * 0.84, cy - r * 0.06); g.lineTo(cx - r * 0.70, cy + r * 0.04); g.lineTo(cx - r * 0.74, cy + r * 0.22); g.stroke();
  g.beginPath(); g.moveTo(cx + r * 0.10, cy - r * 1.0); g.lineTo(cx + r * 0.06, cy - r * 0.86); g.stroke();
  g.restore();

  // ---- deep angular eye sockets (어두운 눈구멍 · 은은한 심연 글로우) ----
  for (const sx of [-1, 1]) {
    const ex = cx + sx * r * 0.40, ey = cy - r * 0.14;
    const socket = () => {
      g.beginPath();
      g.moveTo(ex + sx * r * 0.40, ey - r * 0.36);   // outer top corner — high
      g.lineTo(ex - sx * r * 0.30, ey - r * 0.20);   // inner top corner — low (angry slant)
      g.lineTo(ex - sx * r * 0.24, ey + r * 0.30);   // inner bottom — deep
      g.lineTo(ex + sx * r * 0.38, ey + r * 0.10);   // outer bottom
      g.closePath();
    };
    socket(); g.fillStyle = '#050408'; g.fill();
    // faint abyss ember deep inside the socket (not a round glowing eyeball)
    g.save(); socket(); g.clip();
    g.fillStyle = _rg(g, ex - sx * r * 0.02, ey + r * 0.20, r * 0.02, r * 0.36, [[0, 'rgba(255,138,52,0.50)'], [0.42, 'rgba(160,52,14,0.22)'], [1, 'rgba(0,0,0,0)']]);
    g.fillRect(ex - r * 0.6, ey - r * 0.5, r * 1.2, r * 1.1);
    g.restore();
    socket(); g.lineWidth = S * 0.012; g.strokeStyle = 'rgba(8,6,4,0.9)'; g.stroke();
    // bone rim catch-light along the upper socket edge
    g.strokeStyle = 'rgba(255,238,192,0.42)'; g.lineWidth = S * 0.007;
    g.beginPath(); g.moveTo(ex + sx * r * 0.39, ey - r * 0.34); g.lineTo(ex - sx * r * 0.29, ey - r * 0.19); g.stroke();
  }

  // ---- inverted-triangle nasal bone (역삼각형 코뼈) ----
  g.beginPath();
  g.moveTo(cx, cy + r * 0.08);
  g.lineTo(cx + r * 0.19, cy + r * 0.52);
  g.lineTo(cx + r * 0.06, cy + r * 0.60);
  g.lineTo(cx, cy + r * 0.49);
  g.lineTo(cx - r * 0.06, cy + r * 0.60);
  g.lineTo(cx - r * 0.19, cy + r * 0.52);
  g.closePath();
  g.fillStyle = '#060509'; g.fill();
  g.strokeStyle = 'rgba(255,236,190,0.34)'; g.lineWidth = S * 0.007;
  g.beginPath(); g.moveTo(cx + r * 0.02, cy + r * 0.10); g.lineTo(cx + r * 0.18, cy + r * 0.50); g.stroke();

  // ---- long jaw: dark maxilla gap + tapered row of narrow teeth ----
  g.fillStyle = 'rgba(8,5,3,0.88)';
  g.beginPath(); g.moveTo(cx - r * 0.50, cy + r * 0.62); g.lineTo(cx + r * 0.50, cy + r * 0.62); g.lineTo(cx + r * 0.46, cy + r * 0.72); g.lineTo(cx - r * 0.46, cy + r * 0.72); g.closePath(); g.fill();
  const teeth = () => {
    g.beginPath();
    g.moveTo(cx - r * 0.46, cy + r * 0.70);
    g.lineTo(cx + r * 0.46, cy + r * 0.70);
    g.lineTo(cx + r * 0.40, cy + r * 1.02);
    g.lineTo(cx - r * 0.40, cy + r * 1.02);
    g.closePath();
  };
  teeth();
  g.fillStyle = _lg(g, 0, cy + r * 0.70, 0, cy + r * 1.02, [[0, '#f3e6c0'], [0.42, '#cbb584'], [0.78, '#917a4a'], [1, '#544428']]);
  g.fill();
  g.strokeStyle = '#0a0705'; g.lineWidth = S * 0.012; teeth(); g.stroke();
  g.save(); teeth(); g.clip();
  // individual narrow teeth gaps, fanning slightly with the tapered jaw
  g.strokeStyle = 'rgba(10,7,4,0.92)'; g.lineWidth = S * 0.010; g.lineCap = 'butt';
  for (let k = -2; k <= 2; k++) {
    const xt = cx + k * r * 0.155;
    const xb = cx + k * r * 0.135;
    g.beginPath(); g.moveTo(xt, cy + r * 0.68); g.lineTo(xb, cy + r * 1.04); g.stroke();
  }
  // tooth highlights + bite shadow
  g.strokeStyle = 'rgba(255,248,224,0.42)'; g.lineWidth = S * 0.005;
  for (let k = -2; k <= 1; k++) {
    const xt = cx + k * r * 0.155 + r * 0.11;
    const xb = cx + k * r * 0.135 + r * 0.10;
    g.beginPath(); g.moveTo(xt, cy + r * 0.73); g.lineTo(xb, cy + r * 0.98); g.stroke();
  }
  g.fillStyle = _lg(g, 0, cy + r * 0.70, 0, cy + r * 0.80, [[0, 'rgba(0,0,0,0.55)'], [1, 'rgba(0,0,0,0)']]);
  g.fillRect(cx - r * 0.5, cy + r * 0.70, r, r * 0.12);
  g.restore();
  // chin plate shadow line
  g.strokeStyle = 'rgba(22,15,7,0.55)'; g.lineWidth = S * 0.008;
  g.beginPath(); g.moveTo(cx - r * 0.41, cy + r * 1.04); g.lineTo(cx + r * 0.41, cy + r * 1.04); g.stroke();
  g.restore(); // v3.5.2 (#39259): balance the top-level save — it leaked the 90° cell transform into the next cells (bar · shell · chip drawn off-canvas → reel looked completely black)
}


function _symBar(g, cx, cy, S) {
  const w = S * 0.62, h = S * 0.36, rx = cx - w / 2, ry = cy - h / 2;
  g.save();
  g.shadowColor = 'rgba(255,180,60,0.55)'; g.shadowBlur = S * 0.08; g.shadowOffsetY = S * 0.012;
  _rr(g, rx, ry, w, h, S * 0.055);
  g.fillStyle = _lg(g, 0, ry, 0, ry + h, [[0, '#fff3c6'], [0.22, '#ffd35c'], [0.5, '#c88c24'], [0.78, '#8a5510'], [1, '#3f2406']]);
  g.fill();
  g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.lineWidth = S * 0.018; g.strokeStyle = '#1b0e02'; g.stroke();
  // black enamel inset
  const iw = w * 0.80, ih = h * 0.66;
  _rr(g, cx - iw / 2, cy - ih / 2, iw, ih, S * 0.035);
  g.fillStyle = _lg(g, 0, cy - ih / 2, 0, cy + ih / 2, [[0, '#2a2620'], [0.35, '#0c0b0a'], [0.7, '#050505'], [1, '#1a1712']]);
  g.fill();
  g.lineWidth = S * 0.012; g.strokeStyle = 'rgba(255,225,150,0.65)'; g.stroke();
  _rr(g, cx - iw / 2 + S * 0.022, cy - ih / 2 + S * 0.022, iw - S * 0.044, ih - S * 0.044, S * 0.024);
  g.lineWidth = S * 0.006; g.strokeStyle = 'rgba(255,210,110,0.40)'; g.stroke();
  // BAR lettering — beveled gold
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.font = `900 ${S * 0.225}px "Arial Black", Impact, "Helvetica Neue", sans-serif`;
  g.lineWidth = S * 0.026; g.strokeStyle = '#3a2005'; g.strokeText('BAR', cx, cy + S * 0.014);
  g.fillStyle = _lg(g, 0, cy - S * 0.09, 0, cy + S * 0.09, [[0, '#fff7d8'], [0.32, '#ffdc70'], [0.62, '#d2952a'], [1, '#7c4a0c']]);
  g.fillText('BAR', cx, cy + S * 0.014);
  // rivets on the plate corners
  for (const p of [[rx + S * 0.045, ry + S * 0.045], [rx + w - S * 0.045, ry + S * 0.045], [rx + S * 0.045, ry + h - S * 0.045], [rx + w - S * 0.045, ry + h - S * 0.045]]) {
    _rivet(g, p[0], p[1], S * 0.018);
  }
  // top specular sheen
  g.fillStyle = _lg(g, 0, ry, 0, ry + h * 0.45, [[0, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]);
  _rr(g, rx + S * 0.03, ry + S * 0.02, w - S * 0.06, h * 0.34, S * 0.04); g.fill();
  g.restore();
}

function _symShell(g, cx, cy, S) {
  g.save();
  const drawShell = (ox, oy, rot, sc) => {
    g.save(); g.translate(ox, oy); g.rotate(rot); g.scale(sc, sc);
    const w = S * 0.20, h = S * 0.57, rx = -w / 2, ry = -h / 2;
    g.shadowColor = 'rgba(255,70,50,0.45)'; g.shadowBlur = S * 0.06;
    // red hull (top 70%)
    g.fillStyle = _lg(g, rx, 0, rx + w, 0, [[0, '#5f0f0b'], [0.18, '#c2201a'], [0.42, '#ff5c48'], [0.60, '#d92a20'], [0.84, '#8a120d'], [1, '#420906']]);
    _rr(g, rx, ry, w, h * 0.72, S * 0.028); g.fill();
    g.shadowBlur = 0;
    g.lineWidth = S * 0.016; g.strokeStyle = '#1d0504'; g.stroke();
    // crimp
    g.fillStyle = 'rgba(30,4,3,0.55)';
    g.beginPath(); g.ellipse(0, ry + h * 0.045, w * 0.36, h * 0.030, 0, 0, Math.PI * 2); g.fill();
    // brass base (bottom 32%)
    g.fillStyle = _lg(g, rx, 0, rx + w, 0, [[0, '#4a3210'], [0.16, '#a97c2c'], [0.40, '#ffe9a8'], [0.60, '#e3b45c'], [0.84, '#8a5f1c'], [1, '#3a270a']]);
    _rr(g, rx - S * 0.012, ry + h * 0.68, w + S * 0.024, h * 0.34, S * 0.03); g.fill();
    g.lineWidth = S * 0.016; g.strokeStyle = '#1d1204'; g.stroke();
    // thick metallic rim
    g.fillStyle = _lg(g, rx, 0, rx + w, 0, [[0, '#5a3d14'], [0.2, '#c39443'], [0.45, '#fff3cc'], [0.65, '#d9a750'], [0.85, '#7a5218'], [1, '#2e1e08']]);
    _rr(g, rx - S * 0.028, ry + h * 0.90, w + S * 0.056, h * 0.14, S * 0.028); g.fill();
    g.lineWidth = S * 0.016; g.strokeStyle = '#160e03'; g.stroke();
    // printed line + vertical specular
    g.fillStyle = 'rgba(255,235,200,0.35)'; g.fillRect(rx + w * 0.14, ry + h * 0.50, w * 0.72, S * 0.012);
    g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(rx + w * 0.16, ry + h * 0.10, w * 0.12, h * 0.55);
    g.restore();
  };
  drawShell(cx - S * 0.12, cy - S * 0.015, -0.15, 1.0);
  drawShell(cx + S * 0.13, cy + S * 0.02, 0.14, 0.94);
  _star4(g, cx - S * 0.205, cy + S * 0.185, S * 0.070, 'rgba(255,248,220,0.95)');
  _star4(g, cx + S * 0.19, cy - S * 0.06, S * 0.040, 'rgba(255,235,190,0.8)');
  g.restore();
}

function _symChip(g, cx, cy, S) {
  const R = S * 0.285;
  g.save();
  g.shadowColor = 'rgba(255,190,80,0.5)'; g.shadowBlur = S * 0.08;
  // black clay body
  g.fillStyle = _rg(g, cx - R * 0.3, cy - R * 0.35, R * 0.1, R * 1.25, [[0, '#4b4336'], [0.35, '#2a251d'], [0.72, '#14110d'], [1, '#060504']]);
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
  g.shadowBlur = 0;
  g.lineWidth = S * 0.024; g.strokeStyle = '#090705'; g.stroke();
  // gold rim ring
  g.lineWidth = S * 0.030; g.strokeStyle = _lg(g, cx - R, cy - R, cx + R, cy + R, [[0, '#fff2c4'], [0.35, '#e3b55a'], [0.65, '#9a6c24'], [1, '#f4d27e']]);
  g.beginPath(); g.arc(cx, cy, R * 0.86, 0, Math.PI * 2); g.stroke();
  // 8 edge spots on the rim
  g.lineWidth = S * 0.034; g.lineCap = 'butt';
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    g.strokeStyle = k % 2 ? '#ffe8ac' : '#d5a348';
    g.beginPath(); g.arc(cx, cy, R * 0.925, a - 0.16, a + 0.16); g.stroke();
  }
  // inner dark field + gold hairline
  g.fillStyle = _rg(g, cx, cy, R * 0.05, R * 0.66, [[0, '#20303f'], [0.5, '#0d151d'], [1, '#05080c']]);
  g.beginPath(); g.arc(cx, cy, R * 0.66, 0, Math.PI * 2); g.fill();
  g.lineWidth = S * 0.010; g.strokeStyle = 'rgba(255,215,130,0.55)'; g.stroke();
  // center gold emblem
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.font = `900 ${S * 0.235}px "Arial Black", Impact, "Helvetica Neue", sans-serif`;
  g.lineWidth = S * 0.022; g.strokeStyle = '#2b1a04'; g.strokeText('$', cx, cy + S * 0.012);
  g.fillStyle = _lg(g, 0, cy - S * 0.09, 0, cy + S * 0.09, [[0, '#fff8da'], [0.35, '#ffd768'], [0.7, '#c98f2a'], [1, '#6b400a']]);
  g.fillText('$', cx, cy + S * 0.012);
  // specular sweep + glint
  g.globalAlpha = 0.5; g.strokeStyle = '#fff8e0'; g.lineWidth = S * 0.012;
  g.beginPath(); g.arc(cx, cy, R * 0.94, Math.PI * 1.12, Math.PI * 1.42); g.stroke();
  g.globalAlpha = 1;
  _star4(g, cx + R * 0.62, cy - R * 0.66, S * 0.055, 'rgba(255,246,214,0.9)');
  g.restore();
}

const SYM_DRAW = { seven: _symSeven, diamond: _symDiamond, skull: _symSkull, bar: _symBar, shell: _symShell, chip: _symChip };

function drawSymbolCell(g, id, x, y, S) {
  _reelBackdrop(g, x, y, S);
  const fn = SYM_DRAW[id] || _symSeven;
  g.save();
  _rr(g, x + S * 0.085, y + S * 0.085, S * 0.83, S * 0.83, S * 0.075);
  g.clip();
  fn(g, x + S / 2, y + S / 2, S);
  g.restore();
}

function makeReelTexture(maxAniso = 8) {
  // canvas: 6 cells along u (circumference scroll → world Y) · 1 cell tall along v (drum axis → world X).
  // each cell is drawn rotated 90° inside its strip segment so the symbol stands upright on the drum.
  // v3.5.2 (#39259): every cell is rendered on its own scratch canvas (reset + clear) and then copied into the
  // strip, so a leaked canvas state / transform inside one symbol draw can never push the following cells
  // off-canvas again (the first three symbols drew, the last three were blank transparent → black reel).
  const cell = REEL_CELL;
  const n = SYMBOL_IDS.length;
  const cv = document.createElement('canvas');
  cv.width = cell * n; cv.height = cell;
  const g = cv.getContext('2d');
  const scratch = document.createElement('canvas');
  scratch.width = cell; scratch.height = cell;
  const cg = scratch.getContext('2d');
  for (let i = 0; i < n; i++) {
    if (typeof cg.reset === 'function') cg.reset();
    else { cg.setTransform(1, 0, 0, 1, 0, 0); cg.globalAlpha = 1; cg.globalCompositeOperation = 'source-over'; cg.shadowBlur = 0; cg.shadowColor = 'rgba(0,0,0,0)'; }
    cg.clearRect(0, 0, cell, cell);
    cg.save();
    cg.translate(cell / 2, cell / 2);
    cg.rotate(Math.PI / 2);
    try { drawSymbolCell(cg, SYMBOL_IDS[i], -cell / 2, -cell / 2, cell); } catch (e) { console.warn('[BLUFF CLUB] jackpot reel symbol failed:', SYMBOL_IDS[i], e && e.message ? e.message : e); }
    try { cg.restore(); } catch (_) {}
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(scratch, i * cell, 0);
    g.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.max(4, Math.min(16, maxAniso || 4));
  tex.needsUpdate = true;
  return tex;
}
function symbolAngle(k) { return (2 * Math.PI * (k + 0.5)) / SYMBOL_IDS.length; }

// v3.4 FINAL (#38054): smooth reel motion profile — ease-in accel → constant cruise → long quartic ease-out.
// Normalized position f(p) ∈ [0,1]: f(0)=0 · velocity 0 at start and at landing (no snap/slam).
const REEL_A = 0.10, REEL_B = 0.56;
const REEL_VMAX = 1 / (REEL_A * 0.5 + (REEL_B - REEL_A) + (1 - REEL_B) * 0.25);
function reelEase(p) {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  if (p < REEL_A) {
    const u = p / REEL_A;
    return REEL_VMAX * REEL_A * (u * u * u - 0.5 * u * u * u * u);
  }
  if (p < REEL_B) return REEL_VMAX * (REEL_A * 0.5 + (p - REEL_A));
  const u = (p - REEL_B) / (1 - REEL_B);
  const q = 1 - u;
  return REEL_VMAX * (REEL_A * 0.5 + (REEL_B - REEL_A)) + REEL_VMAX * (1 - REEL_B) * (1 - q * q * q * q) * 0.25;
}

/* ------------------------------------------------------------------ 3D scene */
class JackpotScene {
  constructor(host) {
    this.host = host;
    this.ready = false;
    this.errors = [];
    this.destroyed = false;
    this.reels = []; // { group, spin:{...} }
    this.lever = null;
    this.leverAngle = 0;
    this.leverAnim = null;
    this.bulbs = [];
    this.bulbFlash = 0;
    this.winFlash = 0;
    this.shakeT = 0;
    this.time = 0;
    this.quality = detectQuality().id;
    const aa = this.quality !== 'low';
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: aa, alpha: false, powerPreference: 'high-performance' });
    } catch (e) {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    }
    try { this.renderer.debug.checkShaderErrors = false; } catch (_) {}
    this.renderer.setPixelRatio(Math.min(secondaryDprCap(), window.devicePixelRatio || 1) * (this.quality === 'low' ? 0.85 : 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.domElement.className = 'jp-canvas';
    this.renderer.domElement.setAttribute('aria-label', '3D 잭팟 777 슬롯머신');
    // v3.5.2 (#39259): iOS Safari may drop a WebGL context under memory pressure (or after a long session).
    // preventDefault lets the browser restore it; Three re-initialises the GL state on 'webglcontextrestored',
    // then we simply refit the camera so the slot machine never stays a blank canvas.
    this._onCtxLost = (e) => { try { if (e && e.preventDefault) e.preventDefault(); } catch (_) {} };
    this._onCtxRestored = () => { try { this._resizeKey = null; this.resize(); } catch (_) {} };
    this.renderer.domElement.addEventListener('webglcontextlost', this._onCtxLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this._onCtxRestored, false);
    this.host.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#050409');
    this.scene.fog = new THREE.FogExp2('#08060d', 0.055);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.05, 60);
    this.scene.add(new THREE.HemisphereLight('#8b7fb5', '#1a0d08', 0.72));
    const key = new THREE.SpotLight('#ffe0b0', 70, 12, 0.5, 0.65, 1.5); key.position.set(-1.8, 3.4, 2.6); key.target.position.set(0, 1.2, 0); this.scene.add(key, key.target);
    const cool = new THREE.SpotLight('#7fa8ff', 38, 12, 0.5, 0.7, 1.5); cool.position.set(2.2, 2.6, 1.6); cool.target.position.set(0, 1.15, 0); this.scene.add(cool, cool.target);
    const rim = new THREE.SpotLight('#ff7a4a', 42, 8, 0.5, 0.7, 1.4); rim.position.set(0.6, 2.8, -2.4); rim.target.position.set(0, 1.3, 0); this.scene.add(rim, rim.target);
    this.winPoint = new THREE.PointLight('#ffd070', 0, 8, 2); this.winPoint.position.set(0, 1.9, 1.1); this.scene.add(this.winPoint);

    // dark glossy floor under the machine
    const floor = new THREE.Mesh(new THREE.CircleGeometry(3.2, 48), new THREE.MeshStandardMaterial({ color: 0x121016, roughness: 0.55, metalness: 0.55 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = 0.02; this.scene.add(floor);
    this.raf = 0;
    this.initPromise = this._init();
  }

  async _init() {
    try {
      const loader = new GLTFLoader();
      const g = await loader.loadAsync(SLOT_URL);
      if (this.destroyed) return;
      const root = g.scene;
      root.scale.setScalar(MODEL_SCALE);
      root.position.y = MACHINE_Y;
      root.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if (!m) return;
          if (m.map) m.map.anisotropy = 4;
          m.envMapIntensity = 0.85;
          if (m.isMeshStandardMaterial) { m.roughness = Math.min(1, Math.max(0.35, m.roughness === undefined ? 0.55 : m.roughness)); m.metalness = Math.max(0.15, m.metalness === undefined ? 0.25 : m.metalness); }
          m.needsUpdate = true;
        });
      });
      this.scene.add(root);
      this.machine = root;
      this._buildHull();
      this._buildReels();
      this._buildLever();
      this._buildMarquee();
      this._resizeKey = null; // v3.5.2: a resize event that fired while the GLB was still loading must not skip the first fitted layout
      this.resize();
      this.ready = true;
      this._loop();
    } catch (e) {
      this.errors.push(String(e && e.message || e).slice(0, 160));
      console.warn('[BLUFF CLUB] jackpot 3D init failed:', e && e.message ? e.message : e);
    }
  }

  _buildHull() {
    // v3.5.2 (#39259): sampled world-space vertices of the slot machine → exact screen-space extent for
    // the camera band fit (a coarse box would include empty corners of the box and over-shrink).
    try {
      const pts = [];
      const v = new THREE.Vector3();
      this.machine.updateWorldMatrix(true, true);
      this.machine.traverse((o) => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
        const pos = o.geometry.attributes.position; const n = pos.count;
        const step = Math.max(1, Math.floor(n / 3000));
        for (let i = 0; i < n; i += step) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          pts.push(v.x, v.y, v.z);
        }
      });
      this._hull = new Float32Array(pts);
    } catch (_) { this._hull = null; }
  }

  _buildReels() {
    let maxAniso = 8;
    try { maxAniso = this.renderer.capabilities.getMaxAnisotropy(); } catch (_) {}
    const tex = makeReelTexture(maxAniso);
    this.reelTex = tex;
    // dark backing plate so the retired painted reels never show behind the drums
    const back = new THREE.Mesh(new THREE.PlaneGeometry(WIN.w + 0.06, WIN.h + 0.06), new THREE.MeshBasicMaterial({ color: 0x030304 }));
    back.position.set(WIN.x, WIN.y, DRUM_Z - DRUM_R - 0.004);
    this.scene.add(back);
    // frame overlay: dark metal panel with 3 pane openings + gold trim
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.34, metalness: 0.88 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xd8a94e, roughness: 0.3, metalness: 0.95, emissive: 0x2a1a04, emissiveIntensity: 0.55 });
    const F = { w: FRAME_W, h: FRAME_H, z: WIN.z };
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(F.w, F.h), frameMat);
    panel.position.set(WIN.x, WIN.y, F.z); this.scene.add(panel);
    this.framePanes = [];
    // (old solid pane/trim planes removed — the shaded holes + trim bars are built below)
    // the real opening: dark metal panel with 3 rectangular holes (shape holes) + gold trim bars around each pane
    const shape = new THREE.Shape();
    shape.moveTo(-F.w / 2, -F.h / 2); shape.lineTo(F.w / 2, -F.h / 2); shape.lineTo(F.w / 2, F.h / 2); shape.lineTo(-F.w / 2, F.h / 2); shape.closePath();
    const paneW = PANE_W, paneH = PANE_H;
    for (let i = 0; i < 3; i++) {
      const hpath = new THREE.Path();
      const x0 = (i - 1) * PITCH - paneW / 2, x1 = (i - 1) * PITCH + paneW / 2, y0 = -paneH / 2, y1 = paneH / 2;
      hpath.moveTo(x0, y0); hpath.lineTo(x1, y0); hpath.lineTo(x1, y1); hpath.lineTo(x0, y1); hpath.closePath();
      shape.holes.push(hpath);
      // gold trim bars (4 thin boxes per pane) at the pane rim — never cover the opening
      const t = 0.012;
      const barT = new THREE.Mesh(new THREE.BoxGeometry(paneW + t * 2, t, 0.02), trimMat); barT.position.set(WIN.x + (i - 1) * PITCH, WIN.y + paneH / 2 + t / 2, F.z + 0.010); this.scene.add(barT);
      const barB = barT.clone(); barB.position.y = WIN.y - paneH / 2 - t / 2; this.scene.add(barB);
      const barL = new THREE.Mesh(new THREE.BoxGeometry(t, paneH, 0.02), trimMat); barL.position.set(WIN.x + (i - 1) * PITCH - paneW / 2 - t / 2, WIN.y, F.z + 0.010); this.scene.add(barL);
      const barR = barL.clone(); barR.position.x = WIN.x + (i - 1) * PITCH + paneW / 2 + t / 2; this.scene.add(barR);
    }
    const cutGeo = new THREE.ShapeGeometry(shape);
    const cut = new THREE.Mesh(cutGeo, frameMat);
    cut.position.set(WIN.x, WIN.y, F.z + 0.006);
    this.scene.add(cut);
    panel.visible = false;

    // 3 cylindrical drums
    const geo = new THREE.CylinderGeometry(DRUM_R, DRUM_R, DRUM_W, 48, 1, true);    for (let i = 0; i < 3; i++) {
      const grp = new THREE.Group();
      grp.position.set(WIN.x + (i - 1) * PITCH, WIN.y, DRUM_Z);
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.40, metalness: 0.26, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.30, side: THREE.DoubleSide }));
      mesh.rotation.z = Math.PI / 2; // cylinder axis → X (left-right), circumference scrolls vertically
      grp.add(mesh);
      // side caps
      const capMat = new THREE.MeshStandardMaterial({ color: 0x0c0c10, roughness: 0.5, metalness: 0.7 });
      for (const sx of [-1, 1]) {
        const cap = new THREE.Mesh(new THREE.CircleGeometry(DRUM_R, 24), capMat);
        cap.rotation.y = sx * Math.PI / 2;
        cap.position.x = sx * DRUM_W / 2;
        grp.add(cap);
      }
      grp.rotation.x = symbolAngle(0);
      this.scene.add(grp);
      this.reels.push({ group: grp, mesh, spin: null, draw: symbolAngle(0) });
    }
  }

  _buildLever() {
    const grp = new THREE.Group();
    grp.position.set(LEVER_PIVOT.x, LEVER_PIVOT.y, LEVER_PIVOT.z);
    const steel = new THREE.MeshStandardMaterial({ color: 0xd7dde8, roughness: 0.24, metalness: 0.96 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2c33, roughness: 0.4, metalness: 0.85 });
    // base housing
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.09, 18), dark);
    base.rotation.z = Math.PI / 2; base.position.x = -0.03; grp.add(base);
    // arm (tilted slightly right like the classic machine)
    const armGrp = new THREE.Group();
    armGrp.rotation.z = -0.21;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.78, 16), steel);
    rod.position.y = 0.39; armGrp.add(rod);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.07, 16), dark);
    neck.position.y = 0.03; armGrp.add(neck);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.062, 20, 16), new THREE.MeshStandardMaterial({ color: 0xe8eef8, roughness: 0.2, metalness: 0.98 }));
    knob.position.y = 0.80; armGrp.add(knob);
    grp.add(armGrp);
    grp.rotation.x = 0;
    this.scene.add(grp);
    this.lever = grp;
    this.leverArm = armGrp;
  }

  _buildMarquee() {
    // v3.5.2 (#39259): the marquee lamps used to float in mid-air (z 0.47, y 2.0) across the 'Play Nickels'
    // glass text. They now sit as a neat row of small brass lamps embedded on the sign's top bezel
    // (slanted glass: top edge y 2.256 / z -0.092, surface normal (0,-0.944,0.328), sign centre x ≈ -0.104).
    const matOff = new THREE.MeshBasicMaterial({ color: 0x33240f });
    const geo = new THREE.SphereGeometry(0.011, 12, 10);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(geo, matOff.clone());
      m.position.set(-0.524 + i * 0.105, 2.234, -0.084);
      this.scene.add(m);
      this.bulbs.push(m);
    }
  }

  // free vertical band between the title pills (.jp-top) and the bottom panel (.jp-bottom / pass banner), in host px
  _bandPx() {
    try {
      const hr = this.host.getBoundingClientRect();
      if (!hr.height || !hr.width) return null;
      const stage = this.host.parentElement;
      const topEl = stage && stage.querySelector('.jp-top');
      const botEl = stage && stage.querySelector('.jp-bottom');
      if (!topEl || !botEl) return null;
      const tr = topEl.getBoundingClientRect(), br = botEl.getBoundingClientRect();
      const top = Math.max(0, tr.bottom - hr.top) + 4;
      const bottom = Math.min(hr.height, br.top - hr.top) - 4;
      if (!(bottom - top >= 110)) return null;
      return { top, bottom };
    } catch (_) { return null; }
  }

  _screenExtent() {
    const cam = this.camera, w = this._w, h = this._h;
    if (!this._hull || !this._hull.length || !w || !h) return null;
    const P = this._hull; const v = this._pv || (this._pv = new THREE.Vector3());
    let xMin = 1e9, xMax = -1e9, yMin = 1e9, yMax = -1e9;
    for (let i = 0; i < P.length; i += 3) {
      v.set(P[i], P[i + 1], P[i + 2]).project(cam);
      const px = (v.x * 0.5 + 0.5) * w, py = (1 - (v.y * 0.5 + 0.5)) * h;
      if (px < xMin) xMin = px; if (px > xMax) xMax = px;
      if (py < yMin) yMin = py; if (py > yMax) yMax = py;
    }
    return (xMin < 1e8) ? { xMin, xMax, yMin, yMax } : null;
  }

  resize() {
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this._w = w; this._h = h;
    const hostChanged = (this._rw !== w || this._rh !== h);
    if (hostChanged) {
      this._rw = w; this._rh = h;
      this.renderer.setSize(w, h, false);
    }
    const rawBand = this._bandPx();
    // UI hidden (e.g. a full-view QA capture, or a view without the jackpot chrome) → the band is gone:
    // leave the camera exactly as it is instead of snapping back to the default framing.
    if (!rawBand && !hostChanged) return;
    // v3.5.2: the held-bonus ticket rows come and go as spins win/consume tickets, which grows/shrinks .jp-bottom.
    // Keep the tightest band seen for this host size so the machine never pumps in and out between spins.
    let band = rawBand;
    if (rawBand) {
      const bk = w + 'x' + h;
      const floor = (this._bandFloor && this._bandFloor.k === bk) ? Math.min(this._bandFloor.b, rawBand.bottom) : rawBand.bottom;
      this._bandFloor = { k: bk, b: floor };
      band = { top: rawBand.top, bottom: floor };
    }
    const key = [w, h, band ? Math.round(band.top) : -1, band ? Math.round(band.bottom) : -1].join(',');
    // only skip when the camera was truly fitted for this host + band (before the GLB/hull exists nothing to fit)
    if (key === this._resizeKey && this._hull && this._hull.length) return; // same host + same band → keep the current camera (no redundant GL resize)
    this._resizeKey = key;
    this.camera.aspect = w / Math.max(1, h);
    const aspect = this.camera.aspect;
    const halfFov = (this.camera.fov * Math.PI) / 360;
    const needW = 1.36 / Math.max(0.35, aspect); // keep the 1.53m wide machine + lever inside portrait screens
    const needH = 3.85;
    let dist = Math.max(5.1, (needW / 2) / Math.tan(halfFov) * 1.16, (needH / 2) / Math.tan(halfFov));
    this.camY = 1.6;
    this.camera.clearViewOffset();
    this.camera.position.set(0, this.camY, dist);
    this.camera.lookAt(0, 1.22, 0);
    this.camera.updateMatrixWorld(true);
    this.camera.updateProjectionMatrix();
    // v3.5.2 (#39259): phones — the 3D stage runs behind the UI. Fit the whole machine (Play Nickels sign →
    // both coin cups) into the free band between the title pills (.jp-top) and the bottom panel / minigame
    // pass banner (.jp-bottom), so the machine is never covered by the banner or buttons.
    if (band) {
      const r0 = this._screenExtent();
      if (r0) {
        const overTop = band.top - r0.yMin, overBot = r0.yMax - band.bottom;
        const overX = Math.max(6 - r0.xMin, r0.xMax - (w - 6));
        if (overTop > 6 || overBot > 6 || overX > 6) {
          const bandH = band.bottom - band.top;
          let zoom = Math.max(1, (r0.yMax - r0.yMin) / Math.max(1, bandH));
          if (overX > 6) zoom = Math.max(zoom, (r0.xMax - r0.xMin) / Math.max(1, w - 12));
          dist = dist * zoom * 1.03;
          this.camera.position.set(0, this.camY, dist);
          this.camera.lookAt(0, 1.22, 0);
          this.camera.updateMatrixWorld(true);
          this.camera.updateProjectionMatrix();
          const r1 = this._screenExtent();
          if (r1) {
            const want = (band.top + band.bottom) / 2;
            let shift = Math.round((r1.yMin + r1.yMax) / 2 - want); // > 0 → machine sits too low → lift it up
            shift = Math.max(-Math.round(h * 0.3), Math.min(Math.round(h * 0.3), shift));
            if (shift !== 0) this.camera.setViewOffset(w, h, 0, shift, w, h);
          }
        }
      }
    }
    this.camDist = dist;
    this.camera.updateProjectionMatrix();
  }

  // ---- lever + reels animation ----
  // clock source: real time, or QA slow-motion capture (__BLUFF_QA__.jpTimeScale 0.42 → 25fps video re-timed to ~60fps)
  _now() {
    const s = (globalThis.__BLUFF_QA__ && Number(globalThis.__BLUFF_QA__.jpTimeScale)) || 1;
    return s === 1 ? performance.now() : performance.now() * s;
  }
  pullLever() {
    this.leverAnim = { t0: this._now(), pulled: false };
  }
  // spin reel i to land on symbol id; resolves via onStop callback
  startReel(i, symId, opts = {}) {
    const r = this.reels[i];
    if (!r) return;
    const k = Math.max(0, SYMBOL_IDS.indexOf(symId));
    const target = symbolAngle(k);
    const cur = r.group.rotation.x;
    // ensure at least `turns` full rotations + land exactly on the symbol angle mod 2π
    const turns = Math.max(1, Math.round(opts.turns || (3 + i))); // integer turns → exact symbol landing (mod 2π = target angle)
    let delta = target - (cur % (Math.PI * 2));
    while (delta < 0) delta += Math.PI * 2;
    const total = Math.PI * 2 * turns + delta;
    const now = this._now();
    const delay = opts.delay || 0;
    r.settle = null;
    r.spin = {
      t0: now + delay * 1000,
      dur: (opts.dur || 1.25) * 1000,
      from: cur,
      total,
      target,
      stopAt: now + delay * 1000 + (opts.dur || 1.25) * 1000,
      onStop: opts.onStop || null,
      stopped: false,
      suspense: !!opts.suspense,
    };
  }
  revealReels(reels, opts = {}) {
    // reels: [symId, symId, symId]; timeline: lever → 3 reels staggered → tension stop on last
    const now = this._now();
    this.pullLever();
    const pair = reels[0] === reels[1];
    const strong = pair && reels[0] === 'seven';
    const t0 = opts.at || now;
    // v3.4.5 (#38790): every outcome lands reel 3 at SPIN_SYNC.burstAt (3.90 s) — the user track's burst peak.
    this.startReel(0, reels[0], { delay: SPIN_SYNC.r0.delay, dur: SPIN_SYNC.r0.dur, turns: 2.4, onStop: () => opts.onReelStop && opts.onReelStop(0) });
    this.startReel(1, reels[1], { delay: SPIN_SYNC.r1.delay, dur: SPIN_SYNC.r1.dur, turns: 3.1, onStop: () => opts.onReelStop && opts.onReelStop(1) });
    this.startReel(2, reels[2], { delay: SPIN_SYNC.r2.delay, dur: SPIN_SYNC.r2.dur, turns: strong ? 4.7 : pair ? 4.1 : 3.6, suspense: pair, onStop: () => opts.onReelStop && opts.onReelStop(2) });
    this.lastReels = reels.slice();
    this.spinDoneAt = Math.max(...this.reels.map((r) => (r.spin ? r.spin.stopAt : now)));
  }
  flashWin(level) {
    this.winFlash = Math.max(0.6, Math.min(2.2, 0.5 + level * 0.34));
    this.bulbFlash = this.winFlash;
    this.shakeT = level >= 4 ? 0.55 : 0.28;
  }

  _loop() {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(() => this._loop());
    // v3.5.3 (#39271): inactive-tab render sleep — no GPU work while the tab is hidden
    if (typeof document !== 'undefined' && document.hidden) return;
    const now = this._now();
    const dt = Math.min(0.05, (now - (this._last || now)) / 1000);
    this._last = now;
    this.time += dt;
    // lever: smooth ease-in-out pull down toward the player → damped-spring return
    if (this.leverAnim) {
      const a = this.leverAnim;
      const PULL = 0.46, MAXA = 1.12;
      const p = (now - a.t0) / 1000;
      if (p < PULL) {
        const k = Math.max(0, p / PULL);
        const ease = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; // easeInOutCubic
        this.leverAngle = MAXA * ease;
      } else {
        // critically-under-damped spring: x(0)=MAXA, x'(0)=0 → soft overshoot & settle
        const s = p - PULL;
        const zeta = 0.42, wn = 15.5, wd = wn * Math.sqrt(1 - zeta * zeta);
        const env = Math.exp(-zeta * wn * s);
        const ang = MAXA * env * (Math.cos(wd * s) + (zeta * wn / wd) * Math.sin(wd * s));
        if (s > 1.5 || Math.abs(ang) < 0.0015) { this.leverAngle = 0; this.leverAnim = null; }
        else this.leverAngle = ang;
      }
    }
    if (this.lever) this.lever.rotation.x = this.leverAngle;
    // reels — smooth accel → cruise → long ease-out, then a tiny mechanical settle bounce (≤ 4°)
    for (let i = 0; i < this.reels.length; i++) {
      const r = this.reels[i];
      const s = r.spin;
      if (s) {
        if (now < s.t0) continue;
        const p = Math.min(1, (now - s.t0) / s.dur);
        r.group.rotation.x = s.from + s.total * reelEase(p);
        if (p >= 1 && !s.stopped) {
          s.stopped = true;
          const base = s.from + s.total;
          r.group.rotation.x = base;
          r.spin = null;
          r.settle = { t0: now, amp: 0.12, base }; // amp 0.12 rad → ~3.7° nose bounce before resting
          if (s.onStop) { try { s.onStop(); } catch (_) {} }
        }
      } else if (r.settle) {
        const t = (now - r.settle.t0) / 1000;
        if (t > 0.5) { r.group.rotation.x = r.settle.base; r.settle = null; }
        else r.group.rotation.x = r.settle.base + r.settle.amp * Math.exp(-15 * t) * Math.sin(34 * t);
      }
    }
    // win flash — soft sine pulse + travelling chase (no stepped blinking)
    if (this.winFlash > 0) {
      this.winFlash = Math.max(0, this.winFlash - dt * 0.9);
      const f = this.winFlash;
      if (this.winPoint) this.winPoint.intensity = Math.pow(Math.min(1, f), 1.4) * 26;
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 9.5);
      for (let i = 0; i < this.bulbs.length; i++) {
        const chase = 0.5 + 0.5 * Math.sin(this.time * 6.0 - i * 0.85);
        const k = f * (0.30 + 0.70 * (0.55 * pulse + 0.45 * chase));
        this.bulbs[i].material.color.setRGB(0.22 + k * 2.6, 0.16 + k * 1.9, 0.05 + k * 0.6);
      }
    } else {
      if (this.winPoint) this.winPoint.intensity = 0;
      for (let i = 0; i < this.bulbs.length; i++) {
        // smooth travelling sine wave (idle marquee)
        const w = 0.5 + 0.5 * Math.sin(this.time * 2.4 - i * 0.55);
        const on = 0.16 + 0.40 * w;
        this.bulbs[i].material.color.setRGB(0.55 * on + 0.03, 0.36 * on, 0.10 * on);
      }
    }
    // camera micro shake on big win (softened frequencies)
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      const k = this.shakeT;
      this.camera.position.x = Math.sin(this.time * 46) * 0.014 * k * 3;
      this.camera.position.y = this.camY + Math.cos(this.time * 39) * 0.010 * k * 3;
    } else if (this.camDist) {
      this.camera.position.x = 0;
      this.camera.position.y = this.camY;
      this.camera.position.z = this.camDist;
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    try {
      const el = this.renderer && this.renderer.domElement;
      if (el) { el.removeEventListener('webglcontextlost', this._onCtxLost, false); el.removeEventListener('webglcontextrestored', this._onCtxRestored, false); }
    } catch (_) {}
    try { this.reelTex && this.reelTex.dispose(); } catch (_) {}
    // v3.4.1 perf: free geometry + every texture (GLB maps included) + materials, then force-lose the GL context
    // immediately so repeated #/jackpot entries never pile up WebGL contexts (iPad / phone Safari crash cause).
    try {
      const seenG = new Set(), seenM = new Set(), seenT = new Set();
      const TEX_KEYS = ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'specularMap', 'bumpMap', 'envMap', 'lightMap', 'clearcoatMap'];
      this.scene && this.scene.traverse((o) => {
        if (!o.isMesh) return;
        if (o.geometry && o.geometry.dispose && !seenG.has(o.geometry)) { seenG.add(o.geometry); try { o.geometry.dispose(); } catch (_) {} }
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) {
          if (!m || seenM.has(m)) continue; seenM.add(m);
          for (const k of TEX_KEYS) { const t = m[k]; if (t && t.dispose && !seenT.has(t)) { seenT.add(t); try { t.dispose(); } catch (_) {} } }
          if (m.dispose) { try { m.dispose(); } catch (_) {} }
        }
      });
    } catch (_) {}
    try {
      this.renderer.dispose();
      try { this.renderer.forceContextLoss(); } catch (_) {}
      this.renderer.domElement.remove();
    } catch (_) {}
    this.scene = null; this.camera = null; this.renderer = null; this.machine = null;
    this.reels = []; this.bulbs = []; this.lever = null; this.reelTex = null;
  }
}

function tierLight(f) { return Math.min(1, f); }

/* ------------------------------------------------------------------ view */
export function mountJackpot(root, ctx) {
  const { state, audio, fx } = ctx;
  const scope = createScope();
  // v3.5.3 (#39271): release the lobby home 3D stage (its WebGL context · ~85 geometries / 58 textures) before
  // building the slot-machine scene — it used to stay alive paused behind the jackpot screen.
  try { disposeHomeStage(); } catch (_) {}
  try { audio.startAmbience(); audio.startHomeBgm(); audio.warmFoley && audio.warmFoley(['slot_jackpot_user', 'jp_lever', 'jp_spin', 'jp_stop1', 'jp_stop2', 'jp_stop3', 'jp_tick', 'jp_mech', 'jp_lose', 'jp_ticket']); } catch (_) {}

  let scene = null;
  let busy = false;
  let lastSpin = null; // { reels, tierId, chips, at, bonusText }
  let lastTierId = null;
  let forceNextReels = null; // QA hook
  let shownChips = state.chips;
  let resultHideTimer = null;

  root.innerHTML = `
    <section class="jp screen-jp" data-screen="jackpot">
      <div class="jp-stage" id="jpStage">
        <div class="jp-canvas-host" id="jpCanvasHost"></div>
        <div class="jp-vignette"></div>
        <div class="jp-scan"></div>
        <div class="jp-flash" id="jpFlash"></div>
        <div class="gbar jp-gbar">
          <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
          <div class="gbar-title"><span class="en">DAILY JACKPOT 777</span><small>일일 잭팟 슬롯 · 하루 1회 무료</small></div>
          <span class="gbar-chips">${icon('coin', 13)} <b class="tabular" id="jpChips">${fmt(state.chips)}</b></span>
          <button class="icon-btn gbar-help" type="button" data-act="table" aria-label="당첨표 보기">${icon('help', 18)}</button>
        </div>
        <div class="jp-top">
          <div class="jp-kicker en">${icon('sparkles', 12)} DAILY JACKPOT · 3 REELS · 12 PRIZES</div>
          <h1 class="jp-title en">JACKPOT <em>777</em></h1>
          <div class="jp-stat">
            <span class="jp-pill" id="jpFreePill">오늘 무료 스핀</span>
            <span class="jp-pill" id="jpStreakPill">연속 꽝 0 / ${LOSS_CEILING}</span>
            <span class="jp-pill" id="jpTicketPill">티켓 0</span>
          </div>
        </div>
        <div class="jp-result" id="jpResult" aria-live="polite"></div>
        <aside class="jp-bonus" id="jpBonusCard" aria-label="보유 보너스"></aside>
        <div class="jp-bottom">
          <div class="jp-tickets" id="jpTicketBar"></div>
          <div class="jp-buttons">
            <button type="button" class="btn btn-gold btn-xl jp-spin" id="jpSpinBtn">SPIN</button>
            <button type="button" class="btn btn-ghost jp-sub" data-act="table">${icon('sparkles', 14)} 당첨표 보기</button>
            ${state.isAdmin ? `<button type="button" class="btn btn-ghost jp-sub jp-admin" id="jpReplayBtn" data-act="replay">${icon('refresh', 14)} 다시 돌려보기</button>` : ''}
          </div>
          <p class="jp-note">7·7·7 약 0.25% · 유료 스핀 1회 <b>${fmt(SPIN_COST)} CHIPS</b> · 5연속 꽝 시 무료 스핀 티켓 1장 · 100% 가상 칩 전용</p>
        </div>
      </div>
    </section>`;

  const stageEl = root.querySelector('#jpStage');
  const hostEl = root.querySelector('#jpCanvasHost');
  try {
    scene = new JackpotScene(hostEl);
    window.__JP_SCENE__ = scene;
  } catch (e) {
    console.warn('[BLUFF CLUB] jackpot scene failed:', e && e.message ? e.message : e);
    scene = null;
  }
  const onResize = () => { try { scene && scene.resize(); } catch (_) {} };
  window.addEventListener('resize', onResize);
  scope.add(() => window.removeEventListener('resize', onResize));

  /* ---------- UI state paint ---------- */
  function spinCostState() {
    const free = state.jackpotFreeAvailable();
    const tickets = state.jackpotTicket('spin');
    const poor = state.chips < SPIN_COST;
    if (free) return { mode: 'free', label: '무료 스핀 · 오늘 1회', sub: 'FREE DAILY SPIN', disabled: busy };
    if (tickets > 0) return { mode: 'ticket', label: `스핀 티켓 사용 ×${tickets}`, sub: 'FREE SPIN TICKET', disabled: busy };
    if (!poor) return { mode: 'paid', label: `스핀 · ${fmt(SPIN_COST)} CHIPS`, sub: 'PAID SPIN', disabled: busy };
    return { mode: 'poor', label: `칩 부족 · ${fmt(SPIN_COST)} CHIPS 필요`, sub: 'NOT ENOUGH CHIPS', disabled: true };
  }
  function paint() {
    const elChips = root.querySelector('#jpChips');
    if (elChips) {
      elChips.textContent = fmt(state.chips);
      shownChips = state.chips;
    }
    const freePill = root.querySelector('#jpFreePill');
    if (freePill) {
      const free = state.jackpotFreeAvailable();
      freePill.textContent = free ? '오늘 무료 스핀 남음' : '무료 스핀 사용 완료';
      freePill.classList.toggle('on', free);
    }
    const streak = state.jackpotState.lossStreak || 0;
    const sp = root.querySelector('#jpStreakPill');
    if (sp) { sp.textContent = `연속 꽝 ${streak} / ${LOSS_CEILING}`; sp.classList.toggle('hot', streak >= LOSS_CEILING - 1); }
    const tk = state.jackpotTicket('spin');
    const tp = root.querySelector('#jpTicketPill');
    if (tp) { tp.textContent = `무료 티켓 ×${tk}`; tp.classList.toggle('on', tk > 0); }
    const btn = root.querySelector('#jpSpinBtn');
    if (btn) {
      const st = spinCostState();
      btn.disabled = st.disabled;
      btn.dataset.mode = st.mode;
      btn.innerHTML = busy ? `<span class="en">SPINNING…</span><small>릴이 돌아가는 중…</small>` : `<span class="en">${icon('bolt', 15)} ${esc(st.label)}</span><small class="en">${esc(st.sub)}</small>`;
    }
    // v3.4.5 (#38810): held bonus — wide screens: dark-gold glass card in the side margin · phone: readable 1-line banner above SPIN
    const tks = state.jackpotState.tickets || {};
    const nPass = Number(tks.minigame) || 0, nSpin = Number(tks.spin) || 0, nDisc = Number(tks.discount) || 0, nSkin = Number(tks.skin) || 0;
    const side = root.querySelector('#jpBonusCard');
    if (side) {
      const rows = [];
      if (nPass > 0) rows.push(`<div class="jpb-item jpb-pass">
          <span class="jpb-ico">${icon('dice', 17)}</span>
          <span class="jpb-txt"><b>미니게임 무료 패스 <em class="tabular">×${nPass}</em></b><small>하이로우 · 러시안 룰렛 1판 무료<br>(하루 30회를 다 쓴 뒤 자동 사용)</small></span>
          <button type="button" class="btn btn-gold btn-sm jpb-go" data-act="go-minigames">미니게임 가기 →</button>
        </div>`);
      if (nSpin > 0) rows.push(`<div class="jpb-row"><span>${icon('bolt', 12)} 무료 스핀 티켓</span><b class="tabular">×${nSpin}</b></div>`);
      if (nDisc > 0) rows.push(`<div class="jpb-row"><span>${icon('shop', 12)} 상점 10% 할인 쿠폰</span><b class="tabular">×${nDisc}</b></div>`);
      if (nSkin > 0) rows.push(`<button type="button" class="jpb-row jpb-use" data-act="redeem-skin"><span>${icon('gift', 12)} 스킨 교환권 <b class="tabular">×${nSkin}</b></span><em>사용 →</em></button>`);
      side.innerHTML = rows.length ? `<div class="jpb-head"><span class="en">HELD BONUS</span><b>${icon('gift', 13)} 보유 보너스</b></div>${rows.join('')}` : '';
      side.classList.toggle('show', rows.length > 0);
    }
    const bar = root.querySelector('#jpTicketBar');
    if (bar) {
      const items = [];
      if (nPass > 0) items.push(`<button type="button" class="jp-pass-banner" data-act="go-minigames">
          <span class="jpb-ico">${icon('dice', 16)}</span>
          <span class="jpb-txt"><b>미니게임 무료 패스 <em class="tabular">×${nPass}</em></b><small>하이로우 · 러시안 룰렛 1판 무료</small></span>
          <span class="jpb-go">이동 →</span>
        </button>`);
      if (nSpin > 0) items.push(`<span class="jp-ticket">${icon('bolt', 11)} 무료 스핀 티켓 <b class="tabular">×${nSpin}</b></span>`);
      if (nDisc > 0) items.push(`<span class="jp-ticket">${icon('shop', 11)} 상점 10% 할인 쿠폰 <b class="tabular">×${nDisc}</b></span>`);
      if (nSkin > 0) items.push(`<button type="button" class="jp-ticket jp-voucher" data-act="redeem-skin">${icon('gift', 11)} 스킨 교환권 <b class="tabular">×${nSkin}</b> · 사용</button>`);
      bar.innerHTML = items.join('');
      bar.classList.toggle('has-pass', nPass > 0);
      // v3.5.2 (#39259): held-bonus rows change the height of .jp-bottom → refit the 3D machine band (cheap: skipped when the band is unchanged)
      try { if (scene && scene.ready) scene.resize(); } catch (_) {}
    }
    const replay = root.querySelector('#jpReplayBtn');
    if (replay) replay.disabled = busy || !lastSpin;
    if (lastTierId) {
      const r = root.querySelector('#jpResult');
      if (r && !r.classList.contains('show')) { /* keep hidden between spins */ }
    }
  }

  function setResult(tier, extras = {}) {
    const el = root.querySelector('#jpResult');
    if (!el) return;
    const win = tier && tier.chips > 0;
    if (resultHideTimer) { clearTimeout(resultHideTimer); resultHideTimer = null; }
    el.className = `jp-result show ${win ? 'win ' + (tier.level >= 4 ? 'big' : tier.level >= 3 ? 'mid' : 'small') : 'lose'}`;
    const bonusTxt = [];
    const titleTier = !!(tier && typeof tier.bonus === 'string' && tier.bonus.startsWith('title:'));
    if (tier && tier.bonusText && win && !titleTier) bonusTxt.push(tier.bonusText);
    if (extras.titleNew) bonusTxt.push(`한정 칭호 ‘${extras.titleName || ''}’ 획득!`);
    else if (extras.titleOwned) bonusTxt.push(`한정 칭호 ‘${extras.titleName || ''}’ 이미 보유`);
    if (extras.skin) bonusTxt.push('스킨 교환권 1장 획득 — 도감/진열장에서 사용');
    if (extras.ceiling) bonusTxt.push(`${LOSS_CEILING}연속 꽝 천장 보너스 — 무료 스핀 티켓 1장 지급!`);
    el.innerHTML = `<div class="jpr-card">
      <div class="jpr-combo en">${tier.kind === 'loss' ? '<span class="jpr-sym">꽝</span>' : `<span class="jpr-sym">${esc(tier.combo)}</span>`}</div>
      <div class="jpr-en en">${esc(tier.en)}</div>
      <div class="jpr-kr">${esc(tier.kr)}</div>
      <div class="jpr-chips tabular">${win ? `+${fmt(tier.chips)} CHIPS` : '+0 CHIPS'}</div>
      ${bonusTxt.length ? `<div class="jpr-bonus">${bonusTxt.map((b) => `<span>${icon('gift', 11)} ${esc(b)}</span>`).join('')}</div>` : ''}
    </div>`;
    // banners fade out by themselves so the reels stay readable (big wins stay longer)
    const hideScale = Math.max(0.1, (globalThis.__BLUFF_QA__ && Number(globalThis.__BLUFF_QA__.jpTimeScale)) || 1);
    resultHideTimer = setTimeout(() => { if (scope.alive && el) el.classList.remove('show'); resultHideTimer = null; }, (tier.level >= 4 ? 5200 : 3400) / hideScale);
  }

  function flashStage(kind) {
    const fl = root.querySelector('#jpFlash');
    if (!fl) return;
    fl.className = `jp-flash ${kind}`;
    void fl.offsetWidth;
    fl.classList.add('go');
    setTimeout(() => fl.classList.remove('go'), 900);
  }

  /* ---------- spin flow ---------- */
  async function doSpin(source = 'auto') {
    if (busy) return;
    if (source === 'auto') {
      if (state.jackpotFreeAvailable()) source = 'free';
      else if (state.jackpotTicket('spin') > 0) source = 'ticket';
      else if (state.chips >= SPIN_COST) source = 'paid';
      else { toast(`칩이 부족해요 — 스핀 1회 ${fmt(SPIN_COST)} CHIPS`, 'warn', 1900); try { audio.error(); } catch (_) {} return; }
    }
    if (source === 'replay') {
      if (!lastSpin) return;
    }
    busy = true;
    paint();
    const resultEl = root.querySelector('#jpResult');
    if (resultEl) resultEl.className = 'jp-result';
    let reels, tier, paid = 0;
    if (source === 'replay') {
      reels = lastSpin.reels.slice();
      tier = TIER_BY_ID[lastSpin.tierId] || evaluateReels(reels);
    } else {
      // payment
      if (source === 'free') state.consumeJackpotFree();
      else if (source === 'ticket') state.useJackpotTicket('spin');
      else if (source === 'paid') { paid = state.take(SPIN_COST); }
      reels = (forceNextReels && forceNextReels.length === 3) ? forceNextReels.slice() : spinReels();
      forceNextReels = null;
      tier = evaluateReels(reels);
    }
    paint();

    // run the 3D show (or a timed fallback when WebGL is unavailable)
    let stopCount = 0;
    let finalStopAt = performance.now() + 2400;
    const pair = reels[0] === reels[1];
    const strong = pair && reels[0] === 'seven';
    const winResult = (tier.chips || 0) > 0;
    const startedAt = performance.now();
    try { audio.jackpotLever(); } catch (_) {}
    // v3.4.5 (#38790): user jackpot track starts with the lever pull (reel 3 lands on its 3.90 s burst).
    // The mechanical reel whirr (jp_spin — the tick-tick-tick the user likes) stays underneath, unchanged.
    try { audio.jackpotUserSound({ vol: SPIN_SYNC.userVol }); } catch (_) {}
    try { audio.jackpotSpinStart && setTimeout(() => { try { if (!sceneDone() && scope.alive) audio.jackpotSpinStart(); } catch (_) {} }, 160); } catch (_) {}
    let userFadeTimer = null;
    if (!winResult) userFadeTimer = setTimeout(() => { try { if (scope.alive) audio.jackpotUserStop(SPIN_SYNC.lossFade); } catch (_) {} }, SPIN_SYNC.lossFadeAtMs);
    let stopped1 = false, stopped2 = false, stopped3 = false;
    let tickTimer = null;
    const sceneDone = () => stopCount >= 3;
    if (scene && scene.ready) {
      scene.revealReels(reels, {
        onReelStop: (i) => {
          stopCount += 1;
          try { audio.jackpotStop(i); } catch (_) {}
          if (i === 0) stopped1 = true;
          if (i === 1) stopped2 = true;
          if (i === 2) { stopped3 = true; try { audio.jackpotSpinStop(0.12); } catch (_) {} }
        },
      });
      // suspense tick while the 3rd reel crawls (pair)
      if (pair) {
        tickTimer = setInterval(() => {
          if (stopped3) { clearInterval(tickTimer); return; }
          if (stopped1 && stopped2) { try { audio.jackpotTick(); } catch (_) {} }
        }, strong ? 190 : 260);
      }
      // wait until all reels stopped (safety timeout)
      const t0 = performance.now();
      const waitLimit = 7000 / Math.max(0.1, (globalThis.__BLUFF_QA__ && Number(globalThis.__BLUFF_QA__.jpTimeScale)) || 1);
      while (!sceneDone() && performance.now() - t0 < waitLimit && scope.alive) {
        await new Promise((r) => setTimeout(r, 60));
      }
      if (scope.alive) { try { audio.jackpotSpinStop(0.1); } catch (_) {} }
    } else {
      // fallback: timed reveal without WebGL — same 1.78 / 2.63 / 3.90 s timeline as the 3D reels + audio
      try { audio.jackpotSpinStart(); } catch (_) {}
      await new Promise((r) => setTimeout(r, SPIN_SYNC.r0.delay * 1000 + SPIN_SYNC.r0.dur * 1000)); if (!scope.alive) return;
      try { audio.jackpotStop(0); } catch (_) {}
      await new Promise((r) => setTimeout(r, (SPIN_SYNC.r1.delay - SPIN_SYNC.r0.delay + SPIN_SYNC.r1.dur - SPIN_SYNC.r0.dur) * 1000)); if (!scope.alive) return;
      try { audio.jackpotStop(1); } catch (_) {}
      if (pair) { while (scope.alive && performance.now() - startedAt < SPIN_SYNC.burstAt * 1000 - 200) { try { audio.jackpotTick(); } catch (_) {} await new Promise((r) => setTimeout(r, 220)); } }
      await new Promise((r) => setTimeout(r, Math.max(0, SPIN_SYNC.burstAt * 1000 - (performance.now() - startedAt)))); if (!scope.alive) return;
      try { audio.jackpotStop(2); audio.jackpotSpinStop(0.1); } catch (_) {}
    }
    if (tickTimer) clearInterval(tickTimer);
    if (userFadeTimer) { clearTimeout(userFadeTimer); userFadeTimer = null; }
    if (!winResult) { try { audio.jackpotUserStop(0.12); } catch (_) {} } // loss: the burst tail never runs past the reels
    if (!scope.alive) return;
    await new Promise((r) => setTimeout(r, 220));
    if (!scope.alive) return;

    // ---- settle rewards (never on admin replay) ----
    let extras = { ceiling: false };
    if (source !== 'replay') {
      const win = tier.chips || 0;
      try {
        // v3.5 (#38965): `stake` = chips actually paid for this spin (paid = 10,000 · free/ticket = 0) → 잭팟 777 통계
        state.jackpotResolve({ bet: 0, stake: paid, win, note: `JACKPOT 777 · ${tier.en}${win ? ` +${fmt(win)} CHIPS` : ''}` });
      } catch (_) {}
      const bonus = applyTierBonus(state, tier);
      extras = Object.assign(extras, bonus);
      if (bonus.title) {
        const it = state.profile.shop.owned.title.includes(bonus.title);
        extras.titleNew = !!bonus.titleNew;
        extras.titleOwned = !bonus.titleNew && it;
        extras.titleName = (shopItem('title', bonus.title) || {}).name || '';
      }
      const jp = state.jackpotState;
      if (tier.kind === 'loss') {
        jp.lossStreak = (Number(jp.lossStreak) || 0) + 1;
        if (jp.lossStreak >= LOSS_CEILING) {
          jp.lossStreak = 0;
          state.addJackpotTicket('spin', 1);
          extras.ceiling = true;
        }
      } else {
        jp.lossStreak = 0;
      }
      jp.lastResult = { reels: reels.slice(), tierId: tier.id, chips: win, at: Date.now() };
      state.save();
      state.emit();
      lastSpin = { reels: reels.slice(), tierId: tier.id, chips: win, at: Date.now() };
      lastTierId = tier.id;
    }

    // ---- presentation ----
    if (tier.chips > 0) {
      if (scene && scene.ready) scene.flashWin(tier.level || 1);
      flashStage(tier.level >= 4 ? 'gold' : 'warm');
      try { audio.jackpotWin(tier.level || 1); } catch (_) {}
      try { fx.float(`+${fmt(tier.chips)} CHIPS`, fx.w / 2, fx.h * 0.36, { color: tier.level >= 4 ? '#ffe27a' : '#ffe1a1', size: tier.level >= 4 ? 34 : 24 }); } catch (_) {}
      if (tier.level >= 4) { try { fx.flash('gold'); } catch (_) {} }
    } else {
      try { audio.jackpotLose(); } catch (_) {}
    }
    if (extras.ceiling) { try { audio.jackpotTicket(); toast('5연속 꽝 천장 보너스! 무료 스핀 티켓 +1', 'gold', 2600); } catch (_) {} }
    setResult(tier, extras);
    busy = false;
    paint();
  }

  /* ---------- prize table modal ---------- */
  function openTable() {
    try { audio.click(); } catch (_) {}
    const rows = paytableWithOdds().map((t) => `<tr class="${t.kind === 'loss' ? 'loss' : 'tier t' + t.level}">
      <td class="jt-combo en">${esc(t.combo)}</td>
      <td class="jt-name"><b>${esc(t.en)}</b><small>${esc(t.kr)}</small></td>
      <td class="jt-prob tabular">${fmtProb(t.prob)}</td>
      <td class="jt-chips tabular">${t.chips ? '+' + fmt(t.chips) : '0'}</td>
      <td class="jt-bonus">${esc(t.bonusText || '—')}</td>
    </tr>`).join('');
    const ev = expectedReturn();
    openModal({
      title: 'PRIZE TABLE <span class="modal-kr">잭팟 777 당첨표</span>',
      sub: `12종 조합 · 7·7·7 약 ${fmtProb(tierProbability(TIER_BY_ID.triple_seven))} · 유료 스핀 기대 회수 ${evPercent().toFixed(1)}% (${fmt(Math.round(ev))} / ${fmt(SPIN_COST)} CHIPS)`,
      html: `<div class="jp-table-wrap">
        <table class="jp-table" id="jpPrizeTable">
          <thead><tr><th>조합</th><th>당첨</th><th>확률</th><th>칩</th><th>추가 보상</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="jp-ceiling">
          <span class="jpc-k en">LOSS CEILING · 5연속 꽝 천장</span>
          <span class="jpc-v">연속 꽝 <b class="tabular">${state.jackpotState.lossStreak || 0} / ${LOSS_CEILING}</b> — 5회 연속 꽝이면 무료 스핀 티켓 1장 자동 지급!</span>
        </div>
        <p class="jp-table-note">${icon('shield', 12)} 무료 스핀 1회는 매일 00:00 KST 초기화 · 무료 스핀 티켓이 있으면 10,000 칩보다 먼저 사용됩니다 · 100% 가상 칩 전용</p>
      </div>`,
      panelCls: 'modal-jp-table',
      dismissible: true,
      actions: [{ label: '닫기', cls: 'btn-gold' }],
    });
  }

  /* ---------- events ---------- */
  scope.on(root, 'click', (e) => {
    try { audio.unlock(); } catch (_) {}
    const act = e.target.closest('[data-act]');
    const id = act ? act.getAttribute('data-act') : null;
    if (e.target.closest('#jpSpinBtn')) { try { audio.click(); } catch (_) {} doSpin('auto'); return; }
    if (id === 'back') { try { audio.click(); } catch (_) {} ctx.go('#/lobby'); return; }
    if (id === 'table') { openTable(); return; }
    if (id === 'go-minigames') { try { audio.click(); } catch (_) {} ctx.go('#/minigames'); return; }
    if (id === 'replay') { doSpin('replay'); return; }
    if (id === 'redeem-skin') {
      try { audio.click(); } catch (_) {}
      const r = state.redeemSkinVoucher();
      if (r && r.ok) {
        if (r.altChips) toast(`모든 스킨 보유 — 대체 보상 +${fmt(r.altChips)} CHIPS!`, 'gold', 2600);
        else toast(`스킨 교환권 사용 — ‘${r.name}’ 획득!`, 'gold', 2600);
        try { audio.purchaseSfx(); audio.coinCascade(4, 0.06); } catch (_) {}
      } else toast('사용할 스킨 교환권이 없어요.', 'info', 1500);
      paint();
      return;
    }
  });
  const unsub = state.subscribe(() => { if (scope.alive && !busy) paint(); });
  scope.add(unsub);

  paint();
  return {
    name: 'jackpot',
    destroy() {
      try { audio.jackpotSpinStop(0.05); } catch (_) {}
      try { audio.jackpotUserStop(0.04); } catch (_) {} // v3.4.5: leaving #/jackpot always kills the jackpot track at once
      try { scene && scene.dispose(); } catch (_) {}
      scene = null;
      try { if (window.__JP_SCENE__) delete window.__JP_SCENE__; } catch (_) {}
      scope.destroy();
    },
    debug() {
      return {
        screen: 'jackpot',
        busy,
        chips: state.chips,
        freeAvailable: state.jackpotFreeAvailable(),
        tickets: Object.assign({}, state.jackpotState.tickets),
        lossStreak: state.jackpotState.lossStreak || 0,
        lastSpin: lastSpin ? JSON.parse(JSON.stringify(lastSpin)) : null,
        lastTierId,
        isAdmin: !!state.isAdmin,
        scene3d: scene ? { ready: !!scene.ready, errors: scene.errors || [], reels: scene.reels.map((r) => +((r.group.rotation.x % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2)).toFixed(3)), leverAngle: +(scene.leverAngle || 0).toFixed(3), spinning: scene.reels.some((r) => !!r.spin), mid: scene.mid, dpr: scene.renderer ? scene.renderer.getPixelRatio() : null, texW: scene.reelTex && scene.reelTex.image ? scene.reelTex.image.width : null, texH: scene.reelTex && scene.reelTex.image ? scene.reelTex.image.height : null, texAniso: scene.reelTex ? scene.reelTex.anisotropy : null } : { ready: false, fallback: true },
        jackpotAudio: { userActive: typeof audio.jackpotUserActive === 'function' ? !!audio.jackpotUserActive() : null, sync: SPIN_SYNC, muted: !!audio.muted },
      };
    },
    qaForceReels(reels) { forceNextReels = Array.isArray(reels) ? reels.slice(0, 3) : null; return forceNextReels; },
    qaSpin(reels, source) { if (reels) forceNextReels = reels.slice(0, 3); return doSpin(source || 'auto'); },
    qaOpenTable: openTable,
    qaSetLast(reels, tierId, chips) { lastSpin = { reels: reels.slice(), tierId: tierId || evaluateReels(reels).id, chips: chips || 0, at: Date.now() }; paint(); return true; },
  };
}
