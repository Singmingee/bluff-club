// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v2.3 — Mega Jackpot FX 캔버스 (2D 파티클 풀 · 60fps 유지)
//   · 패턴 연쇄: CRT 화면 안 노란 원/별 스플래시 + 핑크 별 누적 폭발
//   · 베젤 돌파: 화면 밖 3D 공간으로 별이 튀어나감 (빠른 방사형)
//   · 메가 잭팟: 가장자리 스피드라인 + 빨강/노랑 콘페티 폭죽
//   · 피날레: 큰 종이 콘페티가 화면 앞을 천천히 떨어짐
//   Q2(저사양)에서는 파티클 수 45%로 자동 감쇠. Canvas 파티클 풀 상한 고정.
// ─────────────────────────────────────────────────────────────────────────────
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

export class MegaFX {
  constructor() {
    this.cv = document.getElementById('dpMegaFx');
    this.ctx = this.cv ? this.cv.getContext('2d') : null;
    this.w = 0; this.h = 0; this.dpr = 1;
    this.parts = [];       // 스플래시 · 별 · 콘페티(소형) · 종이
    this.lines = [];       // 스피드라인
    this.MAX = 900;
    this.speed = 1;        // 사용자 전환 속도 (1/1.5/2/4) — 빠를수록 짧게
    this.lowQ = false;
    this.raf = 0; this.last = 0; this.pinned = false;
    this.cellBurst = 0;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    if (!this.cv) return;
    // v2.3.2: 풀스크린 2D FX 캔버스 — 모바일(레티나)은 dpr 1 로 제한 (파티클 2D 캔버스 메모리·합성 비용↓, WebGL 컨텍스트 손실 위험↓)
    const mob = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '');
    this.dpr = mob ? 1 : Math.min(1.5, window.devicePixelRatio || 1);
    this.w = window.innerWidth; this.h = window.innerHeight;
    this.cv.width = Math.round(this.w * this.dpr); this.cv.height = Math.round(this.h * this.dpr);
    this.cv.style.width = this.w + 'px'; this.cv.style.height = this.h + 'px';
  }

  setSpeed(x) { this.speed = Math.max(1, Number(x) || 1); }
  setLowQ(b) { this.lowQ = !!b; }
  q(n) { return Math.max(4, Math.round(n * (this.lowQ ? 0.45 : 1))); }

  _kick() {
    if (this.raf || this.pinned) return;
    this.last = performance.now();
    const step = (now) => {
      this.raf = 0;
      try {
        const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000)) * this.speed;
        this.last = now;
        this.update(dt); this.draw();
      } catch (_) { this.parts.length = 0; this.lines.length = 0; }
      if ((this.parts.length || this.lines.length) && !this.pinned) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  _push(p) {
    if (this.parts.length >= this.MAX) {
      // 상한 도달 시 피날레/도형은 오래된 소형 파티클을 밀어내고 우선 삽입
      if (p.kind === 'paper' || p.kind === 'shape') {
        const i = this.parts.findIndex((q) => q.kind === 'confetti' || q.kind === 'circle');
        if (i >= 0) this.parts.splice(i, 1);
      }
    }
    if (this.parts.length < this.MAX) this.parts.push(p);
    // v2.4.1: 파티클이 추가되면 반드시 애니메이션 루프를 깨운다 (v2.4.0 누수: _kick 미호출 → 파티클이 영원히 쌓이고 그려지지 않음)
    this._kick();
  }

  // CRT 화면 안 스플래시: 노란 원 + 별 (ref f_0/f_1)
  splash(rect, row, col, opts = {}) {
    const cx = rect.x + (col + 0.5) / 5 * rect.width + rnd(-0.16, 0.16) * rect.width / 5;
    const cy = rect.y + (row + 0.5) / 3 * rect.height + rnd(-0.16, 0.16) * rect.height / 3;
    const big = opts.big ? 1.55 : 1;
    const nCircle = this.q(opts.n || 7);
    for (let i = 0; i < nCircle; i++) {
      const a = rnd(0, TAU), sp = rnd(20, 150) * big, life = rnd(0.35, 0.85);
      this._push({ kind: 'circle', x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life,
        size: rnd(7, 20) * big, rot: 0, vr: 0, col: i % 3 === 0 ? '#ffd400' : '#ffe94d', drag: 2.4, grav: 40, layer: 1 });
    }
    const nStar = this.q(opts.stars || 6);
    for (let i = 0; i < nStar; i++) {
      const a = rnd(0, TAU), sp = rnd(40, 230) * big, life = rnd(0.45, 1.0);
      this._push({ kind: 'star', x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life,
        size: rnd(5, 13) * big, rot: rnd(0, TAU), vr: rnd(-7, 7), col: Math.random() < 0.45 ? '#ff2b7a' : '#ff4da0', drag: 1.6, grav: 90, layer: 1 });
    }
  }

  // 큰 도형/패턴 플래시: 굵은 황금 도형 (ref f_1 삼각형)
  shapeFlash(rect, symbol) {
    if (this.parts.length > this.MAX - 20) return;
    const kinds = { triangle: 3, star: 5, diamond: 4, circle: 0, x: 4 };
    this._push({ kind: 'shape', shape: symbol || 'triangle', x: rect.x + rect.width / 2, y: rect.y + rect.height / 2,
      vx: 0, vy: 0, life: 0.42, max: 0.42, size: rect.height * 0.46, rot: -0.2, vr: 1.6, col: '#ffe94d', drag: 0, grav: 0, layer: 1 });
  }

  // 화면 밖 3D 공간으로 튀어나오는 별들 (ref f_2)
  burstOut(rect, n = 26) {
    const cnt = this.q(n);
    for (let i = 0; i < cnt; i++) {
      const ang = rnd(0, TAU); const r0 = Math.max(rect.width, rect.height) * rnd(0.35, 0.55);
      const cx = rect.x + rect.width / 2 + Math.cos(ang) * r0 * 1.15, cy = rect.y + rect.height / 2 + Math.sin(ang) * r0 * 0.95;
      const sp = rnd(160, 520);
      const life = rnd(0.7, 1.4);
      this._push({ kind: 'star', x: cx, y: cy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 30, life, max: life,
        size: rnd(8, 20), rot: rnd(0, TAU), vr: rnd(-6, 6), col: Math.random() < 0.6 ? '#ff2140' : '#ffe94d', drag: 1.1, grav: 120, layer: 2 });
    }
  }

  // 화면 가장자리 스피드라인 (ref f_3/f_4)
  speedLines(strength = 1) {
    const cnt = this.q(Math.round(46 * strength));
    for (let i = 0; i < cnt; i++) {
      this.lines.push({ ang: rnd(0, TAU), r: rnd(0.52, 0.72) * Math.max(this.w, this.h) * 0.52, len: rnd(60, 210) * strength,
        sp: rnd(900, 2100) * strength, w: rnd(1.5, 5.5), life: rnd(0.28, 0.62), max: 0.62, col: Math.random() < 0.5 ? '#ff2140' : '#ffe94d' });
    }
    if (this.lines.length > 220) this.lines.splice(0, this.lines.length - 220);
    this._kick();
  }

  // 빨강/노랑 콘페티 폭죽 + 종이 콘페티 (ref f_3~f_5)
  confetti(n = 90, kind = 'burst') {
    const cnt = this.q(n);
    if (kind === 'paper') {
      for (let i = 0; i < cnt; i++) {
        const life = rnd(2.6, 4.2) / Math.min(2, this.speed);
        this._push({ kind: 'paper', x: rnd(-40, this.w + 40), y: rnd(-this.h * 0.25, this.h * 0.15), vx: rnd(-34, 34), vy: rnd(70, 160),
          life, max: life, size: rnd(22, 48), rot: rnd(0, TAU), vr: rnd(-2.6, 2.6), sway: rnd(18, 55), swayP: rnd(0, TAU),
          col: ['#d8d2c2', '#c9c1ad', '#b7c7b0', '#e6d79a', '#cf9aa3', '#f2e9d0'][Math.floor(rnd(0, 6))], drag: 0.2, grav: 26, layer: 3 });
      }
      return;
    }
    for (let i = 0; i < cnt; i++) {
      const side = i % 3;
      let x, y, vx, vy;
      if (side === 0) { x = rnd(0, this.w); y = this.h * rnd(0.18, 0.55); const a = rnd(0, TAU); const s = rnd(280, 780); vx = Math.cos(a) * s; vy = Math.sin(a) * s - 120; }
      else if (side === 1) { x = rnd(-10, 40); y = rnd(this.h * 0.25, this.h * 0.95); vx = rnd(380, 900); vy = rnd(-260, 120); }
      else { x = rnd(this.w - 40, this.w + 10); y = rnd(this.h * 0.2, this.h * 0.95); vx = -rnd(380, 900); vy = rnd(-260, 120); }
      const life = rnd(0.9, 1.9);
      this._push({ kind: 'confetti', x, y, vx, vy, life, max: life, size: rnd(7, 17), rot: rnd(0, TAU), vr: rnd(-12, 12), aspect: rnd(0.35, 0.8),
        col: Math.random() < 0.55 ? '#ff2030' : (Math.random() < 0.6 ? '#ffe94d' : '#ff8a1e'), drag: 0.9, grav: 300, layer: 2 });
    }
  }

  // 고정 모드 (QA 스크린샷용) — 시간을 멈추고 수동 step
  pin(b) { this.pinned = !!b; if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; } if (!b && (this.parts.length || this.lines.length)) this._kick(); }
  step(dt) { this.update(dt); this.draw(); }

  clear() { this.parts.length = 0; this.lines.length = 0; if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; } this.draw(); }

  stats() {
    let circles = 0, stars = 0, confetti = 0, paper = 0, shapes = 0;
    for (const p of this.parts) { if (p.kind === 'circle') circles++; else if (p.kind === 'star') stars++; else if (p.kind === 'confetti') confetti++; else if (p.kind === 'paper') paper++; else shapes++; }
    return { parts: this.parts.length, lines: this.lines.length, circles, stars, confetti, paper, shapes, speed: this.speed, lowQ: this.lowQ, pinned: this.pinned };
  }

  update(dt) {
    const P = this.parts;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.life -= dt;
      if (p.life <= 0) { P[i] = P[P.length - 1]; P.pop(); continue; }
      if (p.kind === 'shape') { p.rot += p.vr * dt; continue; }
      p.vy += (p.grav || 0) * dt; p.vx -= p.vx * (p.drag || 0) * dt; p.vy -= (p.kind === 'paper' ? 0 : p.vy * 0.25 * (p.drag || 0) * dt);
      if (p.kind === 'paper') { p.swayP += dt * 2.1; p.x += (p.vx + Math.sin(p.swayP) * p.sway) * dt; p.y += p.vy * dt; }
      else { p.x += p.vx * dt; p.y += p.vy * dt; }
      p.rot += (p.vr || 0) * dt;
    }
    const L = this.lines;
    for (let i = L.length - 1; i >= 0; i--) {
      const l = L[i]; l.life -= dt;
      if (l.life <= 0) { L[i] = L[L.length - 1]; L.pop(); continue; }
      l.r += l.sp * dt;
    }
  }

  _star(g, x, y, r, rot, n) {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const rr = i % 2 ? r * 0.45 : r; const a = rot + i * Math.PI / n;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath(); g.fill();
  }

  draw() {
    const g = this.ctx; if (!g) return;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    if (!this.parts.length && !this.lines.length) return;
    const cx = this.w / 2, cy = this.h / 2, R = Math.hypot(cx, cy);
    // 스피드라인
    for (const l of this.lines) {
      const k = l.life / l.max; g.globalAlpha = Math.min(1, k * 1.5); g.strokeStyle = l.col; g.lineWidth = l.w; g.lineCap = 'round';
      const x1 = cx + Math.cos(l.ang) * l.r, y1 = cy + Math.sin(l.ang) * l.r;
      const x2 = cx + Math.cos(l.ang) * (l.r + l.len), y2 = cy + Math.sin(l.ang) * (l.r + l.len);
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }
    // 파티클 (레이어 순)
    for (const layer of [1, 2, 3]) {
      for (const p of this.parts) {
        if ((p.layer || 1) !== layer) continue;
        const k = Math.max(0, p.life / p.max);
        if (p.kind === 'circle') {
          g.globalAlpha = Math.min(1, k * 1.6); g.fillStyle = p.col;
          g.beginPath(); g.ellipse(p.x, p.y, p.size * (0.55 + (1 - k) * 0.75), p.size * (0.5 + (1 - k) * 0.62), (p.rot || 0) * 0.3, 0, TAU); g.fill();
        } else if (p.kind === 'star') {
          g.globalAlpha = Math.min(1, k * 1.8); g.fillStyle = p.col; this._star(g, p.x, p.y, p.size * (0.7 + 0.3 * k), p.rot, 5);
        } else if (p.kind === 'shape') {
          const kk = 1 - k; g.globalAlpha = Math.min(1, k * 2.2); g.fillStyle = p.col;
          const s = p.size * (0.75 + 0.45 * kk);
          if (p.shape === 'triangle') { g.beginPath(); g.moveTo(p.x, p.y - s * 0.78); g.lineTo(p.x + s * 0.72, p.y + s * 0.55); g.lineTo(p.x - s * 0.72, p.y + s * 0.55); g.closePath(); g.fill(); }
          else if (p.shape === 'star') this._star(g, p.x, p.y, s * 0.72, p.rot, 5);
          else if (p.shape === 'diamond') { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-s * 0.5, -s * 0.5, s, s); g.restore(); }
          else this._star(g, p.x, p.y, s * 0.6, p.rot, 8);
        } else if (p.kind === 'confetti') {
          g.globalAlpha = Math.min(1, k * 2.0); g.fillStyle = p.col;
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-p.size / 2, -p.size * p.aspect / 2, p.size, p.size * p.aspect); g.restore();
        } else if (p.kind === 'paper') {
          g.globalAlpha = Math.min(1, k * 2.4) * 0.92; g.fillStyle = p.col;
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, 0.72 + 0.28 * Math.abs(Math.sin(p.swayP * 0.9)));
          g.fillRect(-p.size / 2, -p.size * 0.34, p.size, p.size * 0.68); g.restore();
        }
      }
    }
    g.globalAlpha = 1;
  }
}
