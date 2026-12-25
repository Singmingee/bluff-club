// BLUFF CLUB — juice layer: canvas particles, coin homing, shatter, confetti, screen shake, hitstop, floating text

import { fxDprCap } from '../game3d/quality.js?v=3.5.2';

const TAU = Math.PI * 2;
const REDUCE_MOTION = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

class FX {
  constructor() {
    this.canvas = null;
    this.ctx = null;
    this.texts = null;
    this.app = null;
    this.parts = [];
    this.running = false;
    this.dpr = 1;
    this.w = 0;
    this.h = 0;
    this._boundLoop = this._loop.bind(this);
  }

  init() {
    this.canvas = document.getElementById('fxCanvas');
    this.texts = document.getElementById('fxTexts');
    this.app = document.getElementById('app');
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this._resize();
    window.addEventListener('resize', () => this._resize());
  }

  _resize() {
    if (!this.canvas) return;
    this.dpr = Math.min(fxDprCap(), window.devicePixelRatio || 1); // v3.2.3: low 등급 1.0
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    if (this.ctx) this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  centerOf(el) {
    if (!el || !el.getBoundingClientRect) return { x: this.w / 2 || 200, y: this.h / 2 || 200, w: 0, h: 0, rect: { left: 0, top: 0, width: 0, height: 0 } };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, rect: r };
  }

  burst(x, y, opts = {}) {
    if (REDUCE_MOTION) return;
    const count = opts.count === undefined ? 26 : opts.count;
    const colors = opts.colors || ['#f2c46d', '#ffe1a1', '#e5484d', '#ffffff'];
    const speed = opts.speed || [2, 9];
    const gravity = opts.gravity === undefined ? 0.22 : opts.gravity;
    const size = opts.size || [2.5, 6];
    const shape = opts.shape || 'circle';
    const a0 = opts.angle === undefined ? 0 : opts.angle;
    const spread = opts.spread === undefined ? TAU : opts.spread;
    for (let i = 0; i < count; i++) {
      const ang = a0 + (Math.random() - 0.5) * spread;
      const sp = speed[0] + Math.random() * (speed[1] - speed[0]);
      this.parts.push({
        kind: shape,
        x: x + (Math.random() - 0.5) * (opts.jitter || 6),
        y: y + (Math.random() - 0.5) * (opts.jitter || 6),
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - (opts.lift || 0),
        g: gravity,
        drag: 0.982,
        size: size[0] + Math.random() * (size[1] - size[0]),
        rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 0.35,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 34 + Math.random() * 26,
        max: 60,
        alpha: 1,
      });
    }
    this._start();
  }

  shatter(rect, colors = ['#f5f1e8', '#f2c46d', '#e5484d', '#2a2f3b']) {
    if (REDUCE_MOTION || !rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const n = 42;
    for (let i = 0; i < n; i++) {
      const px = rect.left + Math.random() * rect.width;
      const py = rect.top + Math.random() * rect.height;
      const dx = px - cx;
      const dy = py - cy;
      const d = Math.max(10, Math.hypot(dx, dy));
      const sp = 2.5 + Math.random() * 6;
      this.parts.push({
        kind: 'shard',
        x: px,
        y: py,
        vx: (dx / d) * sp + (Math.random() - 0.5) * 3,
        vy: (dy / d) * sp - 2 - Math.random() * 3,
        g: 0.42,
        drag: 0.99,
        w: 5 + Math.random() * 10,
        h: 7 + Math.random() * 14,
        rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 0.5,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 48 + Math.random() * 36,
        max: 84,
        alpha: 1,
      });
    }
    this._start();
  }

  confetti(colors = ['#f2c46d', '#ffe1a1', '#e5484d', '#2ed689', '#ffffff']) {
    if (REDUCE_MOTION) return;
    const n = 110;
    const w = this.w || window.innerWidth;
    for (let i = 0; i < n; i++) {
      this.parts.push({
        kind: 'shard',
        x: Math.random() * w,
        y: -10 - Math.random() * 140,
        vx: (Math.random() - 0.5) * 2.6,
        vy: 1.6 + Math.random() * 3.6,
        g: 0.055,
        drag: 0.995,
        w: 5 + Math.random() * 6,
        h: 8 + Math.random() * 9,
        rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 0.4,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 130 + Math.random() * 70,
        max: 200,
        alpha: 1,
      });
    }
    this._start();
  }

  coinsFrom(x, y, targetSel, count = 14) {
    if (REDUCE_MOTION) return;
    const target = typeof targetSel === 'string' ? document.querySelector(targetSel) : targetSel;
    const tc = target ? this.centerOf(target) : { x: (this.w || window.innerWidth) - 90, y: 28 };
    for (let i = 0; i < count; i++) {
      const tx = tc.x + (Math.random() - 0.5) * 20;
      const ty = tc.y + (Math.random() - 0.5) * 12;
      this.parts.push({
        kind: 'coin',
        x,
        y,
        sx: x,
        sy: y,
        cx: x + (Math.random() - 0.5) * 240 + (tx - x) * 0.25,
        cy: Math.min(y, ty) - 60 - Math.random() * 90,
        tx,
        ty,
        t: -i * 0.035,
        life: 44 + Math.random() * 14,
        max: 60,
        size: 6 + Math.random() * 2.6,
        color: '#f2c46d',
        alpha: 0.62,
        delay: i * 0.7,
      });
    }
    this._start();
  }

  coinRain(count = 26) {
    if (REDUCE_MOTION) return;
    const w = this.w || window.innerWidth;
    for (let i = 0; i < count; i++) {
      this.parts.push({
        kind: 'coin',
        x: Math.random() * w,
        y: -20 - Math.random() * 120,
        sx: Math.random() * w,
        sy: -20,
        cx: Math.random() * w,
        cy: 0,
        tx: 0, // 0 target means "rain mode"
        ty: 0,
        t: 0,
        rain: true,
        vx: (Math.random() - 0.5) * 1.4,
        vy: 3 + Math.random() * 3.4,
        vr: (Math.random() - 0.5) * 0.3,
        rot: Math.random() * TAU,
        life: 120 + Math.random() * 40,
        max: 160,
        size: 7 + Math.random() * 4,
        color: '#f2c46d',
        alpha: 1,
      });
    }
    this._start();
  }

  float(text, x, y, opts = {}) {
    if (!this.texts) return;
    const el = document.createElement('div');
    el.className = 'fx-float ' + (opts.cls || '');
    el.textContent = text;
    el.style.left = Math.round(x) + 'px';
    el.style.top = Math.round(y) + 'px';
    el.style.color = opts.color || '#ffe1a1';
    if (opts.size) el.style.fontSize = opts.size + 'px';
    this.texts.appendChild(el);
    const kill = () => el.remove();
    el.addEventListener('animationend', kill, { once: true });
    setTimeout(kill, 1400);
  }

  flash(kind = 'red') {
    const layer = document.getElementById('fxLayer');
    if (!layer) return;
    const el = document.createElement('div');
    el.className = 'fx-flash ' + kind;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 620);
  }

  shake(level = 'sm') {
    if (!this.app) this.app = document.getElementById('app');
    if (!this.app || REDUCE_MOTION) return;
    const cls = level === 'lg' ? 'shake-lg' : 'shake-sm';
    this.app.classList.remove('shake-sm', 'shake-lg');
    void this.app.offsetWidth;
    this.app.classList.add(cls);
    clearTimeout(this._shakeT);
    this._shakeT = setTimeout(() => this.app && this.app.classList.remove('shake-sm', 'shake-lg'), level === 'lg' ? 560 : 320);
  }

  hitstop(ms = 70) {
    if (!this.app) this.app = document.getElementById('app');
    if (!this.app || REDUCE_MOTION) return;
    this.app.classList.add('hitstop');
    clearTimeout(this._hitT);
    this._hitT = setTimeout(() => this.app && this.app.classList.remove('hitstop'), ms);
  }

  _start() {
    if (this.running) return;
    this.running = true;
    requestAnimationFrame(this._boundLoop);
  }

  _loop() {
    if (!this.ctx) {
      this.running = false;
      return;
    }
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    const parts = this.parts;
    let alive = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.kind === 'coin') {
        if (p.rain) {
          p.vy += 0.12;
          p.x += p.vx;
          p.y += p.vy;
          p.rot += p.vr;
          p.life--;
          if (p.y > this.h + 30 || p.life <= 0) {
            p.alpha = 0;
          } else alive++;
        } else {
          p.t += 0.034;
          if (p.t < 0) {
            alive++;
            continue;
          }
          const t = Math.min(1, p.t);
          const e = t * t * (3 - 2 * t);
          const inv = 1 - e;
          p.x = inv * inv * p.sx + 2 * inv * e * p.cx + e * e * p.tx;
          p.y = inv * inv * p.sy + 2 * inv * e * p.cy + e * e * p.ty;
          p.rot = e * 8;
          if (t >= 1) {
            p.alpha = 0;
          } else alive++;
        }
        if (p.alpha > 0.02) {
          ctx.save();
          ctx.globalAlpha = p.rain ? 0.75 : 0.58;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          const s = p.size;
          ctx.fillStyle = '#f2c46d';
          ctx.beginPath();
          ctx.arc(0, 0, s, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = '#9b6c25';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, s * 0.62, 0, TAU);
          ctx.stroke();
          ctx.fillStyle = '#fff3d0';
          ctx.beginPath();
          ctx.arc(-s * 0.25, -s * 0.3, s * 0.22, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
        continue;
      }

      p.vy += p.g;
      p.vx *= p.drag;
      p.vy *= p.drag;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr || 0;
      p.life--;
      if (p.life <= 0 || p.y > this.h + 80) {
        p.alpha = 0;
        continue;
      }
      alive++;
      const fade = p.life < 12 ? p.life / 12 : 1;
      ctx.globalAlpha = fade;
      if (p.kind === 'rect' || p.kind === 'shard') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      } else if (p.kind === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, p.size * 0.5);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.life < 10 ? p.life / 10 : 1), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // prune dead
    if (this.parts.length > 400 || parts.some((p) => p.alpha === 0)) {
      this.parts = parts.filter((p) => p.alpha > 0);
    }
    if (alive > 0 || this.parts.length > 0) {
      requestAnimationFrame(this._boundLoop);
    } else {
      this.running = false;
    }
  }
}

export const fx = new FX();
