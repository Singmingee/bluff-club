// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v1.0 — 5×3 high-DPI slot reel renderer + golden coin particle FX
// Canvas 2D only (painted symbol medallions baked to sprites · 60fps · zero WebGL cost)
// ─────────────────────────────────────────────────────────────────────────────
import { SYMBOL_IDS } from './data.js';

const SPRITE_IDS = [...SYMBOL_IDS, 'six', 'nine'];
const RAND_POOL = ['cherry', 'cherry', 'lemon', 'lemon', 'clover', 'clover', 'bell', 'bell', 'diamond', 'vault', 'seven'];

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function star(g, x, y, r, color) {
  g.save();
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.32;
    if (i === 0) g.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    else g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  g.closePath();
  g.fill();
  g.restore();
}

// ── glyph painters ───────────────────────────────────────────────────────────
function drawCherry(g, S) {
  g.strokeStyle = '#6fbf5a'; g.lineWidth = S * 0.045; g.lineCap = 'round';
  g.beginPath(); g.moveTo(S * 0.50, S * 0.24); g.quadraticCurveTo(S * 0.52, S * 0.42, S * 0.36, S * 0.62); g.stroke();
  g.beginPath(); g.moveTo(S * 0.52, S * 0.28); g.quadraticCurveTo(S * 0.60, S * 0.44, S * 0.66, S * 0.60); g.stroke();
  g.save(); g.translate(S * 0.58, S * 0.26); g.rotate(-0.5);
  g.fillStyle = '#4bd06a'; g.beginPath(); g.ellipse(0, 0, S * 0.16, S * 0.07, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#2d8a44'; g.lineWidth = S * 0.015; g.beginPath(); g.moveTo(-S * 0.13, 0); g.lineTo(S * 0.13, 0); g.stroke();
  g.restore();
  for (const [cx, cy, r] of [[0.36, 0.64, 0.17], [0.66, 0.62, 0.16]]) {
    const rg = g.createRadialGradient(S * (cx - 0.05), S * (cy - 0.06), S * 0.02, S * cx, S * cy, S * r);
    rg.addColorStop(0, '#ff9aa4'); rg.addColorStop(0.4, '#f02a3f'); rg.addColorStop(1, '#8b0c1a');
    g.beginPath(); g.arc(S * cx, S * cy, S * r, 0, Math.PI * 2); g.fillStyle = rg; g.fill();
    g.strokeStyle = 'rgba(60,0,8,.7)'; g.lineWidth = S * 0.015; g.stroke();
    g.beginPath(); g.ellipse(S * (cx - 0.06), S * (cy - 0.07), S * 0.045, S * 0.025, -0.6, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.65)'; g.fill();
  }
}

function drawLemon(g, S) {
  g.save(); g.translate(S * 0.5, S * 0.55); g.rotate(-0.32);
  const lg = g.createLinearGradient(-S * 0.3, -S * 0.2, S * 0.3, S * 0.2);
  lg.addColorStop(0, '#fff9b0'); lg.addColorStop(0.5, '#ffd825'); lg.addColorStop(1, '#e09a00');
  g.beginPath();
  g.moveTo(-S * 0.34, 0);
  g.bezierCurveTo(-S * 0.30, -S * 0.22, -S * 0.05, -S * 0.24, S * 0.24, -S * 0.12);
  g.bezierCurveTo(S * 0.34, -S * 0.06, S * 0.36, S * 0.04, S * 0.24, S * 0.12);
  g.bezierCurveTo(-S * 0.05, S * 0.24, -S * 0.30, S * 0.22, -S * 0.34, 0);
  g.closePath(); g.fillStyle = lg; g.fill(); g.strokeStyle = '#9a6a00'; g.lineWidth = S * 0.02; g.stroke();
  g.beginPath(); g.ellipse(-S * 0.09, -S * 0.09, S * 0.13, S * 0.05, -0.2, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.5)'; g.fill();
  g.restore();
  g.save(); g.translate(S * 0.73, S * 0.30); g.rotate(-0.9); g.fillStyle = '#3fbf5e';
  g.beginPath(); g.ellipse(0, 0, S * 0.13, S * 0.055, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#1d7a38'; g.lineWidth = S * 0.012; g.beginPath(); g.moveTo(-S * 0.1, 0); g.lineTo(S * 0.1, 0); g.stroke();
  g.restore();
}

function drawClover(g, S) {
  for (const a of [-Math.PI / 2, 0, Math.PI / 2, Math.PI]) {
    g.save(); g.translate(S * 0.5, S * 0.5); g.rotate(a);
    const lg = g.createLinearGradient(0, -S * 0.28, 0, 0);
    lg.addColorStop(0, '#8dfaa8'); lg.addColorStop(1, '#1e9c4a');
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(-S * 0.24, -S * 0.04, -S * 0.22, -S * 0.28, 0, -S * 0.30);
    g.bezierCurveTo(S * 0.22, -S * 0.28, S * 0.24, -S * 0.04, 0, 0);
    g.closePath(); g.fillStyle = lg; g.fill();
    g.strokeStyle = 'rgba(8,60,24,.85)'; g.lineWidth = S * 0.018; g.stroke();
    g.restore();
  }
  g.beginPath(); g.moveTo(S * 0.5, S * 0.5); g.quadraticCurveTo(S * 0.54, S * 0.68, S * 0.46, S * 0.80);
  g.strokeStyle = '#2a9a4a'; g.lineWidth = S * 0.035; g.lineCap = 'round'; g.stroke();
  g.beginPath(); g.arc(S * 0.5, S * 0.5, S * 0.035, 0, Math.PI * 2); g.fillStyle = '#fff6c2'; g.fill();
}

function drawBell(g, S) {
  const lg = g.createLinearGradient(S * 0.25, S * 0.25, S * 0.75, S * 0.8);
  lg.addColorStop(0, '#fff3b0'); lg.addColorStop(0.45, '#ffc22e'); lg.addColorStop(1, '#a65e00');
  g.beginPath();
  g.moveTo(S * 0.50, S * 0.24);
  g.bezierCurveTo(S * 0.34, S * 0.24, S * 0.32, S * 0.44, S * 0.27, S * 0.58);
  g.quadraticCurveTo(S * 0.25, S * 0.66, S * 0.20, S * 0.67);
  g.lineTo(S * 0.80, S * 0.67);
  g.quadraticCurveTo(S * 0.75, S * 0.66, S * 0.73, S * 0.58);
  g.bezierCurveTo(S * 0.68, S * 0.44, S * 0.66, S * 0.24, S * 0.50, S * 0.24);
  g.closePath(); g.fillStyle = lg; g.fill(); g.strokeStyle = '#7a4500'; g.lineWidth = S * 0.022; g.stroke();
  g.beginPath(); g.ellipse(S * 0.5, S * 0.68, S * 0.31, S * 0.055, 0, 0, Math.PI * 2); g.fillStyle = '#ffd45c'; g.fill();
  g.strokeStyle = '#7a4500'; g.lineWidth = S * 0.02; g.stroke();
  g.beginPath(); g.arc(S * 0.5, S * 0.755, S * 0.062, 0, Math.PI * 2); g.fillStyle = '#c9861a'; g.fill();
  g.strokeStyle = '#5c3300'; g.lineWidth = S * 0.015; g.stroke();
  g.beginPath(); g.arc(S * 0.5, S * 0.21, S * 0.05, Math.PI, 0); g.strokeStyle = '#c9861a'; g.lineWidth = S * 0.03; g.stroke();
  g.beginPath(); g.ellipse(S * 0.42, S * 0.43, S * 0.035, S * 0.11, 0.25, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill();
}

function drawDiamond(g, S) {
  const pts = [[0.30, 0.34], [0.70, 0.34], [0.84, 0.48], [0.50, 0.84], [0.16, 0.48]];
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(S * x, S * y) : g.moveTo(S * x, S * y)));
  g.closePath();
  const lg = g.createLinearGradient(0, S * 0.3, S, S * 0.85);
  lg.addColorStop(0, '#e5fcff'); lg.addColorStop(0.4, '#5fd8ff'); lg.addColorStop(1, '#7b6bff');
  g.fillStyle = lg; g.fill(); g.strokeStyle = '#0e4a66'; g.lineWidth = S * 0.022; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.78)'; g.lineWidth = S * 0.014;
  g.beginPath(); g.moveTo(S * 0.30, S * 0.34); g.lineTo(S * 0.42, S * 0.48); g.lineTo(S * 0.50, S * 0.84);
  g.lineTo(S * 0.58, S * 0.48); g.lineTo(S * 0.70, S * 0.34); g.stroke();
  g.beginPath(); g.moveTo(S * 0.16, S * 0.48); g.lineTo(S * 0.42, S * 0.48); g.lineTo(S * 0.58, S * 0.48); g.lineTo(S * 0.84, S * 0.48); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.5)';
  g.beginPath(); g.moveTo(S * 0.32, S * 0.35); g.lineTo(S * 0.68, S * 0.35); g.lineTo(S * 0.58, S * 0.45); g.lineTo(S * 0.42, S * 0.45); g.closePath(); g.fill();
  star(g, S * 0.73, S * 0.245, S * 0.07, '#ffffff');
}

function drawVault(g, S) {
  rr(g, S * 0.24, S * 0.26, S * 0.52, S * 0.50, S * 0.06);
  const lg = g.createLinearGradient(S * 0.24, S * 0.26, S * 0.76, S * 0.76);
  lg.addColorStop(0, '#f2f6fb'); lg.addColorStop(0.5, '#98a4b4'); lg.addColorStop(1, '#4a5564');
  g.fillStyle = lg; g.fill(); g.strokeStyle = '#222a34'; g.lineWidth = S * 0.025; g.stroke();
  rr(g, S * 0.29, S * 0.31, S * 0.42, S * 0.40, S * 0.04);
  g.fillStyle = '#2a333e'; g.fill(); g.strokeStyle = '#0c1116'; g.lineWidth = S * 0.015; g.stroke();
  g.beginPath(); g.arc(S * 0.50, S * 0.51, S * 0.15, 0, Math.PI * 2);
  const dg = g.createRadialGradient(S * 0.45, S * 0.45, S * 0.01, S * 0.5, S * 0.51, S * 0.15);
  dg.addColorStop(0, '#fff2b0'); dg.addColorStop(0.6, '#ffc12c'); dg.addColorStop(1, '#8a5a08');
  g.fillStyle = dg; g.fill(); g.strokeStyle = '#3c2600'; g.lineWidth = S * 0.02; g.stroke();
  g.strokeStyle = '#3c2600'; g.lineWidth = S * 0.022;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    g.beginPath();
    g.moveTo(S * 0.5 + Math.cos(a) * S * 0.045, S * 0.51 + Math.sin(a) * S * 0.045);
    g.lineTo(S * 0.5 + Math.cos(a) * S * 0.125, S * 0.51 + Math.sin(a) * S * 0.125);
    g.stroke();
  }
  g.beginPath(); g.arc(S * 0.5, S * 0.51, S * 0.035, 0, Math.PI * 2); g.fillStyle = '#2a1a00'; g.fill();
  for (const [bx, by] of [[0.285, 0.305], [0.715, 0.305], [0.285, 0.715], [0.715, 0.715]]) {
    g.beginPath(); g.arc(S * bx, S * by, S * 0.02, 0, Math.PI * 2); g.fillStyle = '#c9d3e0'; g.fill();
    g.strokeStyle = '#1b222b'; g.lineWidth = S * 0.008; g.stroke();
  }
  g.beginPath(); g.moveTo(S * 0.775, S * 0.47); g.lineTo(S * 0.845, S * 0.57);
  g.strokeStyle = '#aeb9c8'; g.lineWidth = S * 0.042; g.lineCap = 'round'; g.stroke();
}

function bigDigit(g, S, ch, colors, strokeCol, glowCol, extras) {
  g.save();
  g.font = `900 ${Math.round(S * 0.68)}px Oswald, Impact, "Arial Black", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = glowCol; g.shadowBlur = S * 0.11;
  const lg = g.createLinearGradient(0, S * 0.2, 0, S * 0.82);
  lg.addColorStop(0, colors[0]); lg.addColorStop(0.5, colors[1]); lg.addColorStop(1, colors[2]);
  g.lineWidth = S * 0.07; g.strokeStyle = strokeCol; g.lineJoin = 'round';
  g.strokeText(ch, S * 0.5, S * 0.55);
  g.shadowBlur = 0;
  g.fillStyle = lg; g.fillText(ch, S * 0.5, S * 0.55);
  g.lineWidth = S * 0.012; g.strokeStyle = 'rgba(255,255,255,.55)';
  g.strokeText(ch, S * 0.5, S * 0.55 - S * 0.004);
  g.restore();
  if (extras === 'flame') {
    g.save();
    for (const [fx, fy, r] of [[0.30, 0.36, 0.10], [0.70, 0.36, 0.10], [0.50, 0.24, 0.09], [0.26, 0.62, 0.08], [0.74, 0.62, 0.08]]) {
      const fg = g.createRadialGradient(S * fx, S * fy, 1, S * fx, S * fy, S * r);
      fg.addColorStop(0, 'rgba(255,210,90,.9)'); fg.addColorStop(0.6, 'rgba(255,120,30,.5)'); fg.addColorStop(1, 'rgba(255,60,0,0)');
      g.fillStyle = fg; g.beginPath(); g.arc(S * fx, S * fy, S * r, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    bigDigit(g, S, ch, colors, strokeCol, glowCol, null);
  }
  if (extras === 'horn') {
    g.save();
    g.fillStyle = '#5c0a12'; g.strokeStyle = '#ff4d5e'; g.lineWidth = S * 0.018;
    for (const sgn of [-1, 1]) {
      g.beginPath();
      g.moveTo(S * (0.5 + sgn * 0.20), S * 0.30);
      g.quadraticCurveTo(S * (0.5 + sgn * 0.36), S * 0.16, S * (0.5 + sgn * 0.33), S * 0.06);
      g.quadraticCurveTo(S * (0.5 + sgn * 0.24), S * 0.16, S * (0.5 + sgn * 0.12), S * 0.24);
      g.closePath(); g.fill(); g.stroke();
    }
    g.strokeStyle = 'rgba(255,120,130,.85)'; g.lineWidth = S * 0.014; g.lineJoin = 'miter';
    g.beginPath(); g.moveTo(S * 0.56, S * 0.34); g.lineTo(S * 0.50, S * 0.45); g.lineTo(S * 0.57, S * 0.52); g.lineTo(S * 0.49, S * 0.66); g.stroke();
    g.restore();
  }
}

function paintSymbol(id, S) {
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const g = cv.getContext('2d');
  const c = S / 2;
  const palette = {
    cherry: ['#3a1518', '#120506'], lemon: ['#3b3010', '#100c04'], clover: ['#10321c', '#05110a'],
    bell: ['#3a2a10', '#100b04'], diamond: ['#0e2c3a', '#041016'], vault: ['#232a33', '#080b0f'],
    seven: ['#3d1c0a', '#120603'], six: ['#3d060d', '#0d0204'], nine: ['#3d300a', '#120d03'],
  }[id] || ['#222', '#0a0a0a'];
  const ring = {
    cherry: ['#ffb37a', '#8a3b2a'], lemon: ['#ffe98a', '#8a6a1f'], clover: ['#8cf2a8', '#1f6b3a'],
    bell: ['#ffe08a', '#8a611f'], diamond: ['#9ae9ff', '#1f5a72'], vault: ['#e6edf6', '#4a5563'],
    seven: ['#ffb15a', '#8a3a12'], six: ['#ff6b7a', '#6d0a14'], nine: ['#fff0a8', '#7a5e1a'],
  }[id] || ['#aaa', '#333'];
  g.save();
  g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = S * 0.06; g.shadowOffsetY = S * 0.02;
  const bg = g.createRadialGradient(c * 0.78, c * 0.66, S * 0.04, c, c, c * 1.02);
  bg.addColorStop(0, palette[0]); bg.addColorStop(1, palette[1]);
  g.beginPath(); g.arc(c, c, S * 0.465, 0, Math.PI * 2); g.fillStyle = bg; g.fill();
  g.restore();
  const rg = g.createLinearGradient(0, 0, S, S);
  rg.addColorStop(0, ring[0]); rg.addColorStop(0.45, ring[1]); rg.addColorStop(0.7, ring[0]); rg.addColorStop(1, ring[1]);
  g.beginPath(); g.arc(c, c, S * 0.45, 0, Math.PI * 2);
  g.lineWidth = S * 0.05; g.strokeStyle = rg; g.stroke();
  g.beginPath(); g.arc(c, c, S * 0.412, 0, Math.PI * 2);
  g.lineWidth = Math.max(1, S * 0.008); g.strokeStyle = 'rgba(0,0,0,.55)'; g.stroke();
  g.beginPath(); g.arc(c, c, S * 0.385, Math.PI * 1.08, Math.PI * 1.62);
  g.lineWidth = S * 0.018; g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineCap = 'round'; g.stroke();
  g.save();
  if (id === 'cherry') drawCherry(g, S);
  else if (id === 'lemon') drawLemon(g, S);
  else if (id === 'clover') drawClover(g, S);
  else if (id === 'bell') drawBell(g, S);
  else if (id === 'diamond') drawDiamond(g, S);
  else if (id === 'vault') drawVault(g, S);
  else if (id === 'seven') bigDigit(g, S, '7', ['#fff29a', '#ffb02e', '#e2450a'], '#3a1200', 'rgba(255,120,20,.95)', 'flame');
  else if (id === 'six') bigDigit(g, S, '6', ['#ffd0d4', '#ff3349', '#8e0010'], '#2a0004', 'rgba(255,20,40,.95)', 'horn');
  else if (id === 'nine') bigDigit(g, S, '9', ['#fffbe0', '#ffe066', '#d99a00'], '#3a2800', 'rgba(255,220,90,.95)', null);
  g.restore();
  return cv;
}

// v2.4.1: 포스터(벽면 심볼 아이콘)용 — 릴 스프라이트와 같은 화가를 그대로 사용
export function symbolIcon(id, size = 96) { return paintSymbol(id, size); }

// ── Reels ────────────────────────────────────────────────────────────────────
export class Reels {
  constructor({ canvas, fxCanvas, onColumnStop }) {
    this.canvas = canvas;
    this.fxCanvas = fxCanvas;
    this.g = canvas.getContext('2d');
    this.fg = fxCanvas.getContext('2d');
    this.onColumnStop = onColumnStop || (() => {});
    this.overlay = null;   // v2.1: 3D 슬롯 스크린 전용 오버레이 (7/3 선택 · 당첨 플래시 · LED · CRT 스캔라인)
    this.grid = ['cherry', 'lemon', 'clover', 'bell', 'diamond', 'vault', 'seven', 'lemon', 'cherry', 'clover', 'bell', 'vault', 'diamond', 'seven', 'lemon'];
    this.sprites = {};
    this.spriteSize = 0;
    this.dpr = 1; // v2.1: 레트로 픽셀감 — 480×288 내부 해상도 고정 + NearestFilter
    this.w = 0; this.h = 0; this.cw = 0; this.rh = 0;
    this.columns = [0, 1, 2, 3, 4].map(() => ({ spinning: false, pos: 0, strip: null, end: 0, dur: 0, t0: 0 }));
    this.spinRaf = 0;
    this.spinResolve = null;
    this.hl = null;
    this.hlRaf = 0;
    this.particles = [];
    this.fxRaf = 0;
    this.paused = false;
    this._onResize = () => this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(this._onResize);
      this.ro.observe(canvas.parentElement || canvas);
    }
    window.addEventListener('resize', this._onResize);
    this.resize();
    try {
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { this.buildSprites(true); this.draw(); });
    } catch (_) {}
  }

  destroy() {
    try { this.ro && this.ro.disconnect(); } catch (_) {}
    window.removeEventListener('resize', this._onResize);
    cancelAnimationFrame(this.spinRaf);
    cancelAnimationFrame(this.hlRaf);
    cancelAnimationFrame(this.fxRaf);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;
    const w = Math.round(rect.width), h = Math.round(rect.height);
    if (w === this.w && h === this.h && this.spriteSize) return;
    this.w = rect.width; this.h = rect.height;
    // v2.4.2 (#42090): 슬롯 CRT 텍스처 최소 1024px 폭 — 작은 안내 문구까지 또렷하게
    this.dpr = Math.min(5, Math.max(1, 1024 / Math.max(1, rect.width)));
    this.canvas.width = Math.max(2, Math.round(rect.width * this.dpr));
    this.canvas.height = Math.max(2, Math.round(rect.height * this.dpr));
    this.fxCanvas.width = this.canvas.width;
    this.fxCanvas.height = this.canvas.height;
    this.cw = this.w / 5; this.rh = this.h / 3;
    this.buildSprites(true);
    this.draw();
  }

  buildSprites(force = false) {
    if (!this.cw || !this.rh) return;
    const size = Math.max(40, Math.round(Math.min(this.cw, this.rh) * 0.94 * this.dpr));
    if (!force && size === this.spriteSize && Object.keys(this.sprites).length) return;
    this.spriteSize = size;
    this.sprites = {};
    for (const id of SPRITE_IDS) this.sprites[id] = paintSymbol(id, size);
  }

  randSym() {
    return RAND_POOL[Math.floor(Math.random() * RAND_POOL.length)];
  }

  setGrid(grid) {
    if (!Array.isArray(grid) || grid.length !== 15) return;
    this.grid = grid.slice();
    this.hl = null;
    this.draw();
  }

  // ── drawing ──────────────────────────────────────────────────────────────
  // Chrome 캔버스 메모리 회수(eviction)로 스프라이트가 빈 캔버스가 되면 자동 재생성
  verifySprites() {
    if (!this.sprites || !this.sprites.cherry) { this.buildSprites(true); return; }
    const now = performance.now();
    if (now - (this._spCheck || 0) < 700) return;
    this._spCheck = now;
    try {
      const p = this._probe || (this._probe = document.createElement('canvas'));
      p.width = 2; p.height = 2;
      const g = p.getContext('2d', { willReadFrequently: true });
      g.clearRect(0, 0, 2, 2);
      g.drawImage(this.sprites.cherry, 0, 0, 2, 2);
      const d = g.getImageData(0, 0, 2, 2).data;
      let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2] + d[i + 3];
      if (sum < 8) this.buildSprites(true);
    } catch (_) { this.buildSprites(true); }
  }

  draw() {
    this.verifySprites();
    const g = this.g;
    const W = this.w, H = this.h;
    if (!W || !H) return;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    // dark glass back
    const back = g.createLinearGradient(0, 0, 0, H);
    back.addColorStop(0, '#0b0907'); back.addColorStop(0.5, '#120d09'); back.addColorStop(1, '#080605');
    g.fillStyle = back; g.fillRect(0, 0, W, H);

    for (let c = 0; c < 5; c++) {
      const x = c * this.cw;
      const col = this.columns[c];
      // reel strip column
      const cg = g.createLinearGradient(x, 0, x + this.cw, 0);
      cg.addColorStop(0, 'rgba(0,0,0,.55)'); cg.addColorStop(0.12, 'rgba(0,0,0,0)');
      cg.addColorStop(0.5, 'rgba(255,235,200,.05)'); cg.addColorStop(0.88, 'rgba(0,0,0,0)'); cg.addColorStop(1, 'rgba(0,0,0,.55)');
      g.fillStyle = cg; g.fillRect(x, 0, this.cw, H);
      if (col.spinning) this.drawStripCol(c);
      else this.drawGridCol(c);
      // divider
      g.fillStyle = 'rgba(0,0,0,.85)'; g.fillRect(x - 1, 0, 2, H);
      g.fillStyle = 'rgba(255,200,120,.10)'; g.fillRect(x + 1, 0, 1, H);
    }
    // top / bottom depth shadow
    const tg = g.createLinearGradient(0, 0, 0, this.rh * 0.32);
    tg.addColorStop(0, 'rgba(0,0,0,.72)'); tg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = tg; g.fillRect(0, 0, W, this.rh * 0.32);
    const bg2 = g.createLinearGradient(0, H - this.rh * 0.32, 0, H);
    bg2.addColorStop(0, 'rgba(0,0,0,0)'); bg2.addColorStop(1, 'rgba(0,0,0,.72)');
    g.fillStyle = bg2; g.fillRect(0, H - this.rh * 0.32, W, this.rh * 0.32);

    // v2.5.1 (P2-6): 상단 666 확률 마퀴
    if (this.marquee) {
      g.font = '900 20px Oswald, "Galmuri11", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const mw = Math.min(W - 24, g.measureText(this.marquee).width + 34);
      g.fillStyle = 'rgba(6,3,2,.82)'; g.fillRect(W / 2 - mw / 2, 2, mw, 26);
      g.strokeStyle = 'rgba(255,60,60,.55)'; g.lineWidth = 2; g.strokeRect(W / 2 - mw / 2, 2, mw, 26);
      g.fillStyle = '#ff5c6a'; g.fillText(this.marquee, W / 2, 16);
    }
    // highlight pass
    if (this.hl) this.drawHighlight();
    // v2.6.0: 원작 CloverPit 같은 오렌지 릴 창 테두리 (얇은 바깥 잉크선 + 두꺼운 주황 베젤 + 안쪽 금빛 하이라이트)
    g.save();
    g.strokeStyle = '#160a03'; g.lineWidth = 4; rr(g, 2, 2, W - 4, H - 4, 12); g.stroke();
    g.strokeStyle = '#ff8a1e'; g.lineWidth = 9; rr(g, 7, 7, W - 14, H - 14, 10); g.stroke();
    g.strokeStyle = 'rgba(255,214,122,.55)'; g.lineWidth = 2; rr(g, 13, 13, W - 26, H - 26, 6); g.stroke();
    g.restore();
    // v2.1 overlay (choice screen / win flash / LED / CRT finish)
    if (this.overlay) { try { this.overlay(g, W, H); } catch (_) {} }
  }

  spriteFor(id) {
    return this.sprites[id] || this.sprites.cherry;
  }

  drawGridCol(c) {
    const g = this.g;
    for (let r = 0; r < 3; r++) {
      const id = this.grid[r * 5 + c];
      const sp = this.spriteFor(id);
      const size = Math.min(this.cw, this.rh) * 0.98;
      g.drawImage(sp, c * this.cw + (this.cw - size) / 2, r * this.rh + (this.rh - size) / 2, size, size);
    }
  }

  drawStripCol(c) {
    const g = this.g;
    const col = this.columns[c];
    const base = col.pos / this.rh;
    const i0 = Math.floor(base);
    const size = Math.min(this.cw, this.rh) * 0.98;
    const N = col.strip.length;
    for (let k = -1; k <= 3; k++) {
      const i = i0 + k;
      if (i < 0 || i >= N) continue;
      const y = (i - base) * this.rh;
      g.drawImage(this.spriteFor(col.strip[i]), c * this.cw + (this.cw - size) / 2, y + (this.rh - size) / 2, size, size);
    }
  }

  drawHighlight() {
    const g = this.g;
    const hl = this.hl;
    const now = performance.now();
    const t = (now - hl.start) / 1000;
    const pulse = 0.55 + 0.45 * Math.sin(t * 7.5);
    // dim the rest (v2.1: 3D 스크린에서도 심볼이 선명하도록 destination-out 제거 → 재드로잉)
    if (hl.dim) {
      g.fillStyle = 'rgba(4,2,0,.46)';
      g.fillRect(0, 0, this.w, this.h);
      for (const idx of hl.cells) {
        const c = idx % 5, r = Math.floor(idx / 5);
        const sp = this.spriteFor(this.grid[idx]);
        const size = Math.min(this.cw, this.rh) * 0.98;
        g.drawImage(sp, c * this.cw + (this.cw - size) / 2, r * this.rh + (this.rh - size) / 2, size, size);
      }
    }
    for (const idx of hl.cells) {
      const c = idx % 5, r = Math.floor(idx / 5);
      const x = c * this.cw + 3, y = r * this.rh + 3, w = this.cw - 6, h = this.rh - 6;
      g.save();
      g.shadowColor = hl.color; g.shadowBlur = 14 * pulse;
      rr(g, x, y, w, h, 8);
      g.lineWidth = 3.2; g.strokeStyle = hl.color; g.stroke();
      g.shadowBlur = 0;
      const fg2 = g.createLinearGradient(x, y, x, y + h);
      fg2.addColorStop(0, 'rgba(255,236,170,' + (0.22 * pulse).toFixed(3) + ')');
      fg2.addColorStop(0.5, 'rgba(255,190,60,' + (0.05 * pulse).toFixed(3) + ')');
      fg2.addColorStop(1, 'rgba(255,236,170,' + (0.22 * pulse).toFixed(3) + ')');
      rr(g, x, y, w, h, 8); g.fillStyle = fg2; g.fill();
      g.restore();
    }
  }

  // ── highlight control ────────────────────────────────────────────────────
  highlight(cells, opts = {}) {
    const { color = '#ffd15c', dim = true, persist = false } = opts;
    this.hl = { cells: new Set(cells), color, dim, start: performance.now(), persist };
    cancelAnimationFrame(this.hlRaf);
    if (persist) { this.draw(); return; }
    const loop = () => {
      if (!this.hl) return;
      this.draw();
      if (performance.now() - this.hl.start < 1500) this.hlRaf = requestAnimationFrame(loop);
      else { this.hl.persist = true; this.draw(); }
    };
    this.hlRaf = requestAnimationFrame(loop);
  }

  clearHighlight() {
    this.hl = null;
    cancelAnimationFrame(this.hlRaf);
    this.draw();
  }

  // ── spin animation ────────────────────────────────────────────────────────
  // v2.5.1 (P2-6): 릴 위 666 확률 마퀴 (IMG_8847 `666 ◆ 2.7%`)
  setMarquee(text) {
    const t = String(text || '');
    if (this.marquee === t) return;
    this.marquee = t;
    try { this.draw(); } catch (_) {}
  }

  spinTo(grid, opts = {}) {
    const { duration = 1.15, stagger = 0.15, slowSix = false } = opts;
    return new Promise((resolve) => {
      this.hl = null;
      cancelAnimationFrame(this.hlRaf);
      this.clearParticles();
      const N = 36;
      this.grid = grid.slice();
      this.spinResolve = resolve;
      const start = performance.now();
      for (let c = 0; c < 5; c++) {
        const col = this.columns[c];
        col.spinning = true;
        col.pos = 0;
        col.strip = [];
        for (let i = 0; i < N; i++) col.strip.push(this.randSym());
        col.strip[N - 3] = grid[c];
        col.strip[N - 2] = grid[5 + c];
        col.strip[N - 1] = grid[10 + c];
        col.end = (N - 3) * this.rh;
        // v2.5.1 (P2-6): 666/999 전조 — 6·9가 걸린 열은 마지막에 살짝 늦게 + 스터터(두 번 멈칫)로 멈춘다
        const hasSix = slowSix && (grid[c] === 'six' || grid[5 + c] === 'six' || grid[10 + c] === 'six' || grid[c] === 'nine' || grid[5 + c] === 'nine' || grid[10 + c] === 'nine');
        col.slow = hasSix;
        col.dur = (duration + c * stagger + (hasSix ? 0.24 : 0)) * 1000;
        col.t0 = start + c * 30;
      }
      cancelAnimationFrame(this.spinRaf);
      const tick = (now) => {
        let allDone = true;
        for (let c = 0; c < 5; c++) {
          const col = this.columns[c];
          if (!col.spinning) continue;
          let p = Math.max(0, Math.min(1, (now - col.t0) / col.dur));
          if (col.slow && p > 0.86 && p < 0.97) { const q = (p - 0.86) / 0.11; p = 0.86 + (q > 0.5 ? (q - 0.5) * 0.11 : 0); }   // 스터터(멈칫) 전조
          const e = 1 - Math.pow(1 - p, 3);
          col.pos = col.end * e;
          if (p >= 1) {
            col.pos = col.end;
            col.spinning = false;
            this.onColumnStop(c);
          } else allDone = false;
        }
        this.draw();
        if (allDone) {
          this.spinRaf = 0;
          const r = this.spinResolve; this.spinResolve = null;
          if (r) r();
        } else {
          this.spinRaf = requestAnimationFrame(tick);
        }
      };
      this.spinRaf = requestAnimationFrame(tick);
    });
  }

  // ── particles ────────────────────────────────────────────────────────────
  cellCenter(idx) {
    const c = idx % 5, r = Math.floor(idx / 5);
    return { x: c * this.cw + this.cw / 2, y: r * this.rh + this.rh / 2 };
  }

  spawnParticle(x, y, opts = {}) {
    const kinds = opts.kinds || ['coin', 'coin', 'spark', 'spark', 'ember'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const spd = (opts.speed || 5.5) * (0.45 + Math.random() * 0.9);
    const ang = opts.ang != null ? opts.ang + (Math.random() - 0.5) * (opts.spread || 1.2) : -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
    this.particles.push({
      x, y,
      vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - (opts.lift || 1.5),
      g: opts.gravity != null ? opts.gravity : 0.22,
      rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.35,
      size: kind === 'coin' ? 7 + Math.random() * 5 : kind === 'spark' ? 5 + Math.random() * 5 : 3 + Math.random() * 3,
      life: 0, max: (opts.life || 0.95) * (0.7 + Math.random() * 0.6),
      kind,
      color: opts.color || (kind === 'coin' ? '#ffd15c' : kind === 'ember' ? '#ff8a3c' : '#fff3c4'),
    });
    if (!this.fxRaf) {
      this.fxLast = performance.now();
      const loop = (now) => {
        const dt = Math.min(0.05, (now - this.fxLast) / 1000);
        this.fxLast = now;
        this.updateFx(dt);
        if (this.particles.length) this.fxRaf = requestAnimationFrame(loop);
        else { this.fxRaf = 0; this.fg.setTransform(1, 0, 0, 1, 0, 0); this.fg.clearRect(0, 0, this.fxCanvas.width, this.fxCanvas.height); }
      };
      this.fxRaf = requestAnimationFrame(loop);
    }
  }

  burstCell(idx, count = 12, opts = {}) {
    const p = this.cellCenter(idx);
    for (let i = 0; i < count; i++) this.spawnParticle(p.x, p.y, opts);
  }

  burstCells(cells, perCell = 10, opts = {}) {
    for (const idx of cells) this.burstCell(idx, perCell, opts);
  }

  fountain(count = 40, opts = {}) {
    for (let i = 0; i < count; i++) {
      this.spawnParticle(this.w * (0.2 + Math.random() * 0.6), this.h * 0.72, Object.assign({ lift: 4.5, speed: 8, gravity: 0.26 }, opts));
    }
  }

  updateFx(dt) {
    const g = this.fg;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    const alive = [];
    for (const p of this.particles) {
      p.life += dt;
      if (p.life >= p.max) continue;
      p.vy += p.g;
      p.vx *= 0.992;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      const a = Math.max(0, 1 - p.life / p.max);
      g.save();
      g.globalAlpha = a;
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      if (p.kind === 'coin') {
        const sq = Math.abs(Math.cos(p.rot * 1.7));
        g.fillStyle = '#f6b72e';
        g.beginPath(); g.ellipse(0, 0, p.size * (0.5 + 0.5 * sq), p.size, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#fff3b0'; g.lineWidth = 1.4; g.stroke();
        g.fillStyle = 'rgba(255,255,255,.65)';
        g.beginPath(); g.ellipse(-p.size * 0.25, -p.size * 0.3, p.size * 0.22, p.size * 0.32, 0, 0, Math.PI * 2); g.fill();
      } else if (p.kind === 'spark') {
        star(g, 0, 0, p.size, p.color);
      } else {
        g.fillStyle = p.color;
        g.beginPath(); g.arc(0, 0, p.size, 0, Math.PI * 2); g.fill();
      }
      g.restore();
      alive.push(p);
    }
    this.particles = alive;
  }

  clearParticles() {
    this.particles = [];
    cancelAnimationFrame(this.fxRaf);
    this.fxRaf = 0;
    const g = this.fg;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.fxCanvas.width, this.fxCanvas.height);
  }
}
