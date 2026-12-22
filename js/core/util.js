// BLUFF CLUB — shared small utilities

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function fmt(n) {
  const v = Math.round(Number(n) || 0);
  return v.toLocaleString('en-US');
}

export function signed(n) {
  const v = Math.round(Number(n) || 0);
  return (v > 0 ? '+' : '') + fmt(v);
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function randInt(n) {
  if (n <= 0) return 0;
  return Math.floor(Math.random() * n);
}

// Shared game speed/pace multiplier — every game's waits & reveal beats route through pace(ms).
// Profile setting: slow 1.55x · normal 1.0x · fast 0.65x. QA hook can still shrink everything.
export const PACE_FACTOR = { slow: 1.55, normal: 1, fast: 0.65 };
export function pace(ms, mode) {
  const m = mode || globalThis.__BLUFF_PACE__ || 'normal';
  const k = PACE_FACTOR[m] || 1;
  const qa = globalThis.__BLUFF_QA__;
  const qaScale = qa && typeof qa.speed === 'number' ? Math.max(0.01, qa.speed) : 1;
  return Math.max(12, Math.round(Number(ms || 0) * k * qaScale));
}

export function randRange(lo, hi) {
  return lo + Math.random() * (hi - lo);
}

export function pick(arr) {
  return arr[randInt(arr.length)];
}

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Korea Standard Time day key (YYYY-MM-DD)
export function kstDay(ts = Date.now()) {
  return new Date(ts + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

export function timeHM(ts) {
  try {
    return new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ts));
  } catch (_) {
    const d = new Date(ts);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
}

export function animateNumber(el, from, to, dur = 500, formatter = fmt) {
  if (!el) return;
  const a = Number(from) || 0;
  const b = Number(to) || 0;
  if (a === b || dur <= 0 || typeof requestAnimationFrame !== 'function') {
    el.textContent = formatter(b);
    return;
  }
  const t0 = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - t0) / dur);
    const e = 1 - Math.pow(1 - p, 3);
    el.textContent = formatter(Math.round(a + (b - a) * e));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// A cancellable scope: timers, listeners and cleanups all die together when a view unmounts.
// scope.wait(ms) resolves false if the scope was destroyed while waiting.
export function createScope() {
  let alive = true;
  const cleanups = new Set();

  const scope = {
    get alive() {
      return alive;
    },
    wait(ms) {
      return new Promise((resolve) => {
        if (!alive) return resolve(false);
        const delay = pace(ms);
        let stop;
        const t = setTimeout(() => {
          cleanups.delete(stop);
          resolve(alive);
        }, delay);
        stop = () => {
          clearTimeout(t);
          resolve(false);
        };
        cleanups.add(stop);
      });
    },
    on(target, type, fn, opts) {
      if (!target) return () => {};
      target.addEventListener(type, fn, opts);
      const off = () => target.removeEventListener(type, fn, opts);
      cleanups.add(off);
      return off;
    },
    add(fn) {
      cleanups.add(fn);
    },
    destroy() {
      alive = false;
      const list = Array.from(cleanups);
      cleanups.clear();
      for (const fn of list) {
        try {
          fn();
        } catch (_) {}
      }
    },
  };
  return scope;
}

export function parseHash() {
  const raw = (location.hash || '#/lobby').replace(/^#\/?/, '');
  const [pathPart, queryPart] = raw.split('?');
  const path = (pathPart || 'lobby').replace(/\/+$/, '') || 'lobby';
  const query = {};
  if (queryPart) {
    for (const kv of queryPart.split('&')) {
      const [k, v] = kv.split('=');
      if (k) query[decodeURIComponent(k)] = v === undefined ? '1' : decodeURIComponent(v);
    }
  }
  return { path, query };
}

// Small SVG die with pips (face 1..6)
export function dieHTML(face, cls = '') {
  const pips = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  }[face] || [];
  let cells = '';
  for (let i = 0; i < 9; i++) cells += `<i class="pp${pips.includes(i) ? ' on' : ''}"></i>`;
  return `<span class="die f${face} ${cls}" data-face="${face}" role="img" aria-label="주사위 ${face}"><span class="die-pips">${cells}</span></span>`;
}

export function bootFailsafe() {
  // placeholder for future diagnostics
}
