// BLUFF CLUB — GAME 01: GOLD WHEEL (골드 휠 / LUCKY WHEEL)
// Show-stopping VIP canvas wheel: brass/obsidian/gold slices, glowing rim lights, pegs,
// a pointer flapper that physically kicks on every peg pass, synchronized tick… tick… 딱! SFX,
// 3 risk presets (안전 LOW ×2 / 보통 MED ×10 / 극한 HIGH ×50), fast bet controls, last-8 results.

import { createScope, clamp, esc, fmt, signed, randInt } from '../core/util.js?v=3.2.1';
import { icon } from '../core/icons.js?v=3.2.1';
import { toast } from '../core/ui.js?v=3.2.1';

const MIN_BET = 100;
const TAU = Math.PI * 2;

function buildHigh() {
  const seg = Array(60).fill(0);
  seg[7] = 0.5;
  seg[15] = 1;
  seg[30] = 5;
  seg[45] = 50;
  return seg;
}

export const WHEEL_PRESETS = {
  low: {
    key: 'low',
    kr: '안전',
    en: 'LOW',
    sub: '최대 ×2',
    color: '#2ed689',
    segments: [0, 1, 0.5, 1.5, 0, 2, 0, 1, 0.5, 1.5, 2, 1],
  },
  med: {
    key: 'med',
    kr: '보통',
    en: 'MED',
    sub: '최대 ×10',
    color: '#f2c46d',
    segments: [0, 0.5, 0, 1, 0, 0, 1.5, 0, 2, 0, 0.5, 0, 3, 0, 1, 0, 0, 0.5, 0, 10, 0, 1, 0, 0],
  },
  high: {
    key: 'high',
    kr: '극한',
    en: 'HIGH',
    sub: '최대 ×50',
    color: '#e5484d',
    segments: buildHigh(),
  },
};
const PRESET_KEYS = ['low', 'med', 'high'];

function sliceColor(v, i) {
  const dark = i % 2 === 0 ? '#191c25' : '#232733';
  if (v === 0) return dark;
  if (v >= 50) return '#f7cf7a';
  if (v >= 10) return '#b3262c';
  if (v >= 5) return '#a8742a';
  if (v >= 3) return '#9a5426';
  if (v >= 2) return '#7c6026';
  if (v >= 1.5) return '#1e6a4c';
  if (v >= 1) return '#1b5a48';
  return '#26406b';
}
function sliceTextColor(v) {
  if (v === 0) return 'rgba(255,255,255,.34)';
  if (v >= 50) return '#1a1305';
  return '#fff7e6';
}
function multLabel(v) {
  if (v === 0) return '×0';
  if (Number.isInteger(v)) return `×${v}`;
  return `×${v}`;
}

export function mountLuckyWheel(root, ctx, query = {}) {
  const { state, audio, fx } = ctx;
  const scope = createScope();

  const W = {
    phase: 'idle', // idle | spinning | result
    preset: 'med',
    bet: 500,
    rotation: 0, // radians (canvas)
    displayKick: 0,
    pointerKick: 0,
    history: [], // last 8 { mult, win, preset }
    sessionNet: 0,
    lastResult: null,
    notice: null,
    rafId: 0,
    spinning: false,
    size: 320,
    dpr: 1,
  };

  function preset() {
    return WHEEL_PRESETS[W.preset] || WHEEL_PRESETS.med;
  }
  function bestMult() {
    const s = state.stats['lucky-wheel'];
    return s && s.best ? s.best : 0;
  }
  const qaSpeed = () => {
    const qa = globalThis.__BLUFF_QA__;
    return qa && typeof qa.speed === 'number' ? Math.max(0.05, qa.speed) : 1;
  };

  function gbarHTML() {
    return `<div class="gbar">
      <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
      <div class="gbar-title"><span class="en">LUCKY WHEEL</span><small>골드 휠</small></div>
      <span class="gbar-chips">${icon('coin', 13)} <b class="tabular">${fmt(state.chips)}</b></span>
      <button class="icon-btn gbar-help" type="button" data-act="help" aria-label="게임 방법">${icon('help', 18)}</button>
    </div>`;
  }

  // ---------------- CANVAS WHEEL ----------------

  function drawWheel() {
    const canvas = root.querySelector('#lwCanvas');
    if (!canvas) return;
    const ctx2 = canvas.getContext('2d');
    const S = W.size;
    const dpr = W.dpr;
    const cx = (S * dpr) / 2;
    const cy = (S * dpr) / 2;
    const R = (S * dpr) / 2 - 4 * dpr;
    const segs = preset().segments;
    const n = segs.length;
    const segA = TAU / n;
    ctx2.setTransform(1, 0, 0, 1, 0, 0);
    ctx2.clearRect(0, 0, canvas.width, canvas.height);
    ctx2.translate(cx, cy);

    // outer brass rim + glow
    const rimGrad = ctx2.createLinearGradient(-R, -R, R, R);
    rimGrad.addColorStop(0, '#7a5620');
    rimGrad.addColorStop(0.28, '#f2c46d');
    rimGrad.addColorStop(0.55, '#9c6f2c');
    rimGrad.addColorStop(0.8, '#ffe9b8');
    rimGrad.addColorStop(1, '#6e4d1e');
    ctx2.save();
    ctx2.shadowColor = 'rgba(242,196,109,.75)';
    ctx2.shadowBlur = 22 * dpr;
    ctx2.beginPath();
    ctx2.arc(0, 0, R, 0, TAU);
    ctx2.fillStyle = rimGrad;
    ctx2.fill();
    ctx2.restore();

    const innerR = R * 0.9;
    ctx2.save();
    ctx2.beginPath();
    ctx2.arc(0, 0, innerR, 0, TAU);
    ctx2.clip();

    // slices
    for (let i = 0; i < n; i++) {
      const a0 = W.rotation + i * segA;
      const a1 = a0 + segA;
      ctx2.beginPath();
      ctx2.moveTo(0, 0);
      ctx2.arc(0, 0, innerR, a0, a1);
      ctx2.closePath();
      if (segs[i] >= 50) {
        const g = ctx2.createRadialGradient(0, 0, innerR * 0.15, 0, 0, innerR);
        g.addColorStop(0, '#fff3d0');
        g.addColorStop(0.55, '#f7cf7a');
        g.addColorStop(1, '#d99b3c');
        ctx2.fillStyle = g;
      } else {
        ctx2.fillStyle = sliceColor(segs[i], i);
      }
      ctx2.fill();
      ctx2.strokeStyle = 'rgba(242,196,109,.28)';
      ctx2.lineWidth = Math.max(1, 1 * dpr);
      ctx2.stroke();

      // label
      const mid = a0 + segA / 2;
      const v = segs[i];
      const many = n > 24;
      if (many && v === 0) continue; // keep HIGH (60 slices) clean: label only the prize slices
      ctx2.save();
      ctx2.rotate(mid);
      ctx2.translate(innerR * (v >= 50 ? 0.6 : 0.64), 0);
      ctx2.rotate(Math.PI / 2);
      const bigPrize = v >= 5;
      const fs = v >= 50 ? Math.max(11 * dpr, innerR * 0.165) : n <= 12 ? innerR * 0.14 : n <= 24 ? innerR * 0.085 : innerR * 0.105;
      ctx2.font = `900 ${fs}px 'Bahnschrift','DIN Alternate','Arial Narrow',sans-serif`;
      ctx2.textAlign = 'center';
      ctx2.textBaseline = 'middle';
      ctx2.fillStyle = sliceTextColor(v);
      if (bigPrize) {
        ctx2.shadowColor = v >= 50 ? 'rgba(0,0,0,.45)' : 'rgba(255,225,161,.6)';
        ctx2.shadowBlur = 6 * dpr;
      }
      ctx2.fillText(multLabel(v), 0, 0);
      ctx2.restore();
    }

    // radial shading for depth + glossy highlight
    const shade = ctx2.createRadialGradient(0, 0, innerR * 0.1, 0, 0, innerR);
    shade.addColorStop(0, 'rgba(0,0,0,.05)');
    shade.addColorStop(0.8, 'rgba(0,0,0,.12)');
    shade.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx2.fillStyle = shade;
    ctx2.beginPath();
    ctx2.arc(0, 0, innerR, 0, TAU);
    ctx2.fill();
    ctx2.restore();

    // pegs (brass) at slice borders
    for (let i = 0; i < n; i++) {
      const a = W.rotation + i * segA;
      const px = Math.cos(a) * innerR;
      const py = Math.sin(a) * innerR;
      ctx2.beginPath();
      ctx2.arc(px, py, Math.max(1.6 * dpr, (n > 24 ? 2.2 : 3.2) * dpr), 0, TAU);
      ctx2.fillStyle = '#ffe9b8';
      ctx2.shadowColor = 'rgba(255,233,184,.9)';
      ctx2.shadowBlur = 5 * dpr;
      ctx2.fill();
      ctx2.shadowBlur = 0;
    }

    // rim lights (glowing bulbs)
    const bulbs = 20;
    const pulse = W.spinning ? 0.55 + 0.45 * Math.sin(performance.now() / 90) : 0.75;
    for (let i = 0; i < bulbs; i++) {
      const a = (i / bulbs) * TAU + W.rotation * 0.35;
      const bx = Math.cos(a) * R * 0.945;
      const by = Math.sin(a) * R * 0.945;
      ctx2.beginPath();
      ctx2.arc(bx, by, 2.4 * dpr, 0, TAU);
      ctx2.fillStyle = i % 2 === 0 ? `rgba(255,236,180,${0.55 + 0.45 * pulse})` : `rgba(255,170,90,${0.45 + 0.4 * (1 - pulse)})`;
      ctx2.shadowColor = '#ffd98a';
      ctx2.shadowBlur = 8 * dpr;
      ctx2.fill();
      ctx2.shadowBlur = 0;
    }

    // center hub
    const hubR = innerR * 0.34;
    const hubGrad = ctx2.createRadialGradient(-hubR * 0.3, -hubR * 0.35, hubR * 0.1, 0, 0, hubR);
    hubGrad.addColorStop(0, '#3a3f4e');
    hubGrad.addColorStop(0.6, '#161922');
    hubGrad.addColorStop(1, '#080a0f');
    ctx2.beginPath();
    ctx2.arc(0, 0, hubR, 0, TAU);
    ctx2.fillStyle = hubGrad;
    ctx2.fill();
    ctx2.lineWidth = Math.max(2, hubR * 0.06);
    ctx2.strokeStyle = '#f2c46d';
    ctx2.stroke();
    ctx2.fillStyle = '#ffe1a1';
    ctx2.textAlign = 'center';
    ctx2.textBaseline = 'middle';
    ctx2.font = `900 ${Math.max(9 * dpr, hubR * 0.24)}px 'Bahnschrift','DIN Alternate',sans-serif`;
    ctx2.fillText('GOLD WHEEL', 0, -hubR * 0.16);
    ctx2.font = `700 ${Math.max(9 * dpr, hubR * 0.22)}px 'Pretendard','Apple SD Gothic Neo',sans-serif`;
    ctx2.fillStyle = '#f2c46d';
    ctx2.fillText('골드 휠', 0, hubR * 0.26);
  }

  function resizeCanvas() {
    const canvas = root.querySelector('#lwCanvas');
    const wrap = root.querySelector('.lw-canvas-wrap');
    if (!canvas || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const size = Math.max(160, Math.round(rect.width));
    W.size = size;
    W.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * W.dpr);
    canvas.height = Math.round(size * W.dpr);
    drawWheel();
  }

  // ---------------- SPIN ----------------

  function setBet(next, silent = false) {
    const chips = state.chips;
    const maxBet = Math.max(MIN_BET, chips);
    let b = Math.round(Number(next) || 0);
    if (b <= 0) b = MIN_BET;
    b = clamp(Math.round(b / 100) * 100 || MIN_BET, MIN_BET, maxBet);
    W.bet = b;
    if (!silent) audio.chip();
    if (W.phase !== 'spinning') render();
  }

  function adjustBet(kind) {
    if (W.spinning) return;
    const chips = state.chips;
    if (kind === 'allin') setBet(Math.max(MIN_BET, chips));
    else if (kind === 'dbl') setBet(Math.min(Math.max(MIN_BET, chips), W.bet * 2));
    else if (kind === 'half') setBet(Math.max(MIN_BET, Math.floor(W.bet / 2 / 100) * 100));
    else setBet(Number(kind));
  }

  function indexAtPointer(rot, n) {
    const segA = TAU / n;
    // pointer sits at top: angle -PI/2. Slice i occupies [rot + i*segA, rot + (i+1)*segA).
    let rel = (-Math.PI / 2 - rot) % TAU;
    if (rel < 0) rel += TAU;
    return Math.floor(rel / segA) % n;
  }

  function spin() {
    if (W.spinning) return;
    const chips = state.chips;
    if (chips < MIN_BET) {
      toast('칩이 부족해요 — 일일 보너스를 받아가세요!', 'warn');
      return;
    }
    if (W.bet > chips) W.bet = Math.max(MIN_BET, Math.floor(chips / 100) * 100);
    if (chips < W.bet) {
      toast('베팅액보다 칩이 부족해요.', 'warn');
      return;
    }
    const segs = preset().segments;
    const n = segs.length;
    const segA = TAU / n;
    const bet = W.bet;
    state.take(bet);
    W.spinning = true;
    W.phase = 'spinning';
    W.notice = null;
    W.lastResult = null;
    render();

    const idx = randInt(n);
    const mult = segs[idx];
    const turns = 5 + randInt(3) + (W.preset === 'high' ? 1 : 0);
    const start = W.rotation;
    // align slice idx center with the top pointer (-PI/2)
    let target = -Math.PI / 2 - (idx + 0.5) * segA;
    while (target < start + turns * TAU) target += TAU;
    target += TAU * 0.02; // slight settle offset so it doesn't always stop dead-center
    const dur = Math.max(150, 4200 * qaSpeed());
    const t0 = performance.now();
    let lastBoundary = Math.floor(start / segA);
    let lastTickAt = 0;
    let settled = false;
    cancelAnimationFrame(W.rafId);

    const finish = () => {
      if (settled) return;
      settled = true;
      W.rotation = target % TAU;
      W.spinning = false;
      W.pointerKick = 1;
      drawWheel();
      onSpinResult(idx, mult, bet);
    };

    const step = (now) => {
      if (!scope.alive) return;
      const t = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - t, 4); // fast start → dramatic long slow finish
      W.rotation = start + (target - start) * e;
      const boundary = Math.floor(W.rotation / segA);
      if (boundary !== lastBoundary) {
        lastBoundary = boundary;
        W.pointerKick = 1;
        if (now - lastTickAt > 34) {
          lastTickAt = now;
          audio.tick();
        }
      }
      W.pointerKick *= t > 0.9 ? 0.8 : 0.86;
      const ptr = root.querySelector('#lwPointer');
      if (ptr) ptr.style.transform = `rotate(${(W.pointerKick * 26).toFixed(1)}deg)`;
      drawWheel();
      if (t >= 1) {
        finish();
        return;
      }
      W.rafId = requestAnimationFrame(step);
    };
    W.rafId = requestAnimationFrame(step);
    // safety net if rAF is throttled
    setTimeout(() => {
      if (!settled && scope.alive) finish();
    }, dur + 600);
  }

  function onSpinResult(idx, mult, bet) {
    const segs = preset().segments;
    const n = segs.length;
    const payout = Math.floor(bet * mult);
    const net = payout - bet;
    if (payout > 0) state.payout(payout);
    const win = net > 0;
    const presetNow = preset();
    // near-miss check
    const prevV = segs[(idx - 1 + n) % n];
    const nextV = segs[(idx + 1) % n];
    const nearMiss = mult === 0 && (prevV >= (W.preset === 'low' ? 2 : 5) || nextV >= (W.preset === 'low' ? 2 : 5));
    W.sessionNet += net;
    state.recordRound({
      game: 'lucky-wheel',
      net,
      note: `${presetNow.kr} 휠 ${multLabel(mult)} ${mult === 0 ? '꽝' : '적중'}`,
      win,
      extra: { best: mult },
    });

    // FX + audio
    if (mult >= 50) {
      audio.win();
      audio.cashout();
      fx.flash('gold');
      fx.flash('white');
      fx.shake('lg');
      fx.confetti(['#ffe9b8', '#f2c46d', '#e5484d', '#2ed689', '#ffffff']);
      fx.coinsFrom(fx.w / 2, fx.h * 0.5, '#chipPill', 20);
      fx.float('×50 JACKPOT!!!', fx.w / 2, fx.h * 0.36, { color: '#ffe9b8', size: 46 });
    } else if (mult >= 5) {
      audio.win();
      audio.cashout();
      fx.flash('gold');
      fx.shake('sm');
      fx.confetti(['#ffe9b8', '#f2c46d', '#ffffff']);
      fx.coinsFrom(fx.w / 2, fx.h * 0.5, '#chipPill', 14);
      fx.float(`×${mult} BIG WIN!`, fx.w / 2, fx.h * 0.38, { color: '#ffe9b8', size: 38 });
    } else if (mult > 1) {
      audio.cashout();
      fx.flash('gold');
      fx.float(`+${fmt(net)}`, fx.w / 2, fx.h * 0.4, { color: '#8ff5c4', size: 30 });
    } else if (mult === 0) {
      audio.lose();
      fx.flash('red');
      fx.shake('sm');
      fx.float('- ' + fmt(bet), fx.w / 2, fx.h * 0.4, { color: '#ff7b7f', size: 28 });
    } else {
      audio.chip(0, 4);
    }
    if (nearMiss) {
      fx.float(`아깝다! 옆 칸 ×${Math.max(prevV, nextV)}`, fx.w / 2, fx.h * 0.46, { color: '#ffe1a1', size: 24 });
    }
    audio.matchPing();

    W.phase = 'result';
    W.lastResult = { mult, win, bet, payout, net, nearMiss, index: idx, preset: W.preset };
    W.history.unshift({ mult, win, preset: W.preset });
    if (W.history.length > 8) W.history.length = 8;
    W.notice = mult === 0 ? (nearMiss ? '아깝다! 한 칸 차이 — 다시 도전!' : '꽝… 다음 스핀에 복수하자!') : mult >= 50 ? '×50 GOLD JACKPOT!' : `×${mult} 적중! +${fmt(net)} CHIPS`;
    if (W.bet > state.chips) W.bet = Math.max(MIN_BET, Math.floor(state.chips / 100) * 100 || MIN_BET);
    render();
  }

  // ---------------- RENDER ----------------

  function resultBannerHTML() {
    if (W.spinning) return `<span class="lw-idle">${icon('wheel', 13)} 휠이 도는 중… 틱… 틱… … 딱!</span>`;
    if (W.lastResult) {
      const r = W.lastResult;
      const cls = r.mult >= 5 ? 'jackpot' : r.win ? 'win' : r.mult === 0 ? 'lose' : 'neutral';
      return `<b>×${r.mult}</b> <span class="tabular">${r.net >= 0 ? '+' : ''}${fmt(r.net)} CHIPS</span>${r.nearMiss ? '<small> · 아깝다!</small>' : ''}`.replace(/^/, '') + '';
    }
    return `<span class="lw-idle">${icon('bolt', 12)} 베팅하고 SPIN! 멈춘 칸의 배당 ×만큼 즉시 지급!</span>`;
  }

  function render() {
    if (!scope.alive) return;
    const p = preset();
    const chips = state.chips;
    const bet = W.bet;
    const canSpin = !W.spinning && chips >= Math.min(bet, chips) && chips >= MIN_BET;
    const r = W.lastResult;
    const bannerCls = W.spinning ? 'idle' : r ? (r.mult >= 5 ? 'jackpot' : r.win ? 'win' : r.mult === 0 ? 'lose' : 'neutral') : 'idle';
    const betBtns = [100, 500, 1000, 5000]
      .map((v) => `<button type="button" class="hl2-bbtn tabular ${bet === v ? 'active' : ''}" data-act="setbet" data-v="${v}" ${chips < v && bet !== v ? 'disabled' : ''}>${v === 1000 ? '1K' : v === 5000 ? '5K' : fmt(v)}</button>`)
      .join('');
    const hist = W.history.length
      ? W.history.map((h) => `<span class="lw-hist-pill ${h.mult >= 50 ? 'jackpot' : h.mult >= 5 ? 'big' : h.win ? 'win' : h.mult === 0 ? 'lose' : 'neutral'}">×${h.mult}</span>`).join('')
      : `<span class="lw-hist-empty">최근 8판 결과가 여기에 쌓입니다</span>`;

    root.innerHTML = `
    <section class="game lw">
      ${gbarHTML()}
      <div class="lw-wrap felt phase-${W.phase}">
        <div class="hl2-hint">${icon('help', 13)} <span>틱… 틱… 멈출 때! 황동 휠의 배당(×)이 그대로 즉시 지급 — ×50 골드 잭팟을 노려라!</span></div>

        <div class="hl2-stats">
          <div class="hl2-stat"><small>BET · 베팅</small><b class="tabular">${fmt(bet)}</b></div>
          <div class="hl2-stat"><small>LAST · 최근</small><b class="tabular ${r ? (r.win ? 'pos' : r.mult === 0 ? 'neg' : '') : ''}">${r ? '×' + r.mult : '—'}</b></div>
          <div class="hl2-stat"><small>BEST · 최고 배수</small><b class="tabular">${bestMult() > 0 ? '×' + bestMult() : '×—'}</b></div>
          <div class="hl2-stat"><small>SESSION · 손익</small><b class="tabular ${W.sessionNet > 0 ? 'pos' : W.sessionNet < 0 ? 'neg' : ''}">${signed(W.sessionNet)}</b></div>
        </div>

        <div class="lw-presets" role="tablist">
          ${PRESET_KEYS.map((k) => {
            const pr = WHEEL_PRESETS[k];
            return `<button type="button" class="lw-preset ${W.preset === k ? 'active' : ''}" data-act="preset" data-v="${k}" style="--pc:${pr.color}" ${W.spinning ? 'disabled' : ''}>
              <b class="en">${pr.en}</b><span>${pr.kr}</span><small>${pr.sub}</small>
            </button>`;
          }).join('')}
        </div>

        <div class="lw-stage">
          <div class="lw-canvas-wrap">
            <canvas id="lwCanvas" aria-label="골드 휠"></canvas>
            <div class="lw-pointer" id="lwPointer" aria-hidden="true"></div>
          </div>
          <div class="lw-resultbar ${bannerCls}" id="lwResult">${W.spinning ? `<span>${icon('wheel', 13)} 휠이 도는 중… 틱… 틱… … 딱!</span>` : r ? `<b>${r.mult >= 50 ? '' : ''}×${r.mult}${r.mult >= 50 ? ' JACKPOT' : ''}</b> <span class="tabular">${r.net >= 0 ? '+' : ''}${fmt(r.net)} CHIPS</span>${r.nearMiss ? ' <small>· 아깝다!</small>' : ''}` : `<span>${icon('bolt', 12)} 베팅하고 SPIN! 멈춘 칸 배당이 즉시 지급!</span>`}</div>
        </div>

        <div class="hl2-betbar lw-betbar">
          <span class="hl2-betlabel en">BET · 베팅 금액</span>
          <div class="hl2-betbtns">
            ${betBtns}
            <button type="button" class="hl2-bbtn special ${bet === chips && chips > 0 ? 'active' : ''}" data-act="allin" ${chips < MIN_BET || W.spinning ? 'disabled' : ''}>올인</button>
            <button type="button" class="hl2-bbtn special" data-act="dbl" ${chips < MIN_BET || W.spinning ? 'disabled' : ''}>×2</button>
            <button type="button" class="hl2-bbtn special" data-act="half" ${chips < MIN_BET || W.spinning ? 'disabled' : ''}>½</button>
          </div>
          <div class="hl2-betnow"><span class="en">BET</span> ${icon('coin', 13)} <b class="tabular">${fmt(bet)}</b> <small>CHIPS</small></div>
        </div>

        <button type="button" class="btn btn-gold lw-spin" data-act="spin" id="lwSpin" ${canSpin ? '' : 'disabled'}>
          ${W.spinning ? `${icon('wheel', 18)} SPINNING…` : `${icon('wheel', 18)} SPIN! <small>${fmt(bet)} CHIPS · 최대 ×${Math.max(...p.segments)}</small>`}
        </button>

        <div class="lw-hist" id="lwHist">${hist}</div>
      </div>
    </section>`;
    requestAnimationFrame(() => {
      resizeCanvas();
    });
  }

  // ---------------- EVENTS ----------------

  scope.on(root, 'click', (e) => {
    audio.unlock();
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const act = el.getAttribute('data-act');
    if (act === 'back') {
      audio.click();
      ctx.go('#/lobby');
    } else if (act === 'help') {
      audio.click();
      ctx.openRules('lucky-wheel');
    } else if (act === 'preset') {
      if (W.spinning) return;
      audio.click();
      W.preset = el.getAttribute('data-v');
      W.lastResult = null;
      render();
    } else if (act === 'setbet') {
      adjustBet(el.getAttribute('data-v'));
    } else if (act === 'allin') {
      adjustBet('allin');
    } else if (act === 'dbl') {
      adjustBet('dbl');
    } else if (act === 'half') {
      adjustBet('half');
    } else if (act === 'spin') {
      spin();
    }
  });

  const onResize = () => {
    if (W.phase !== 'spinning') resizeCanvas();
  };
  window.addEventListener('resize', onResize);
  scope.add(() => window.removeEventListener('resize', onResize));
  scope.add(() => cancelAnimationFrame(W.rafId));

  // ---------------- BOOT ----------------

  render();
  if (query.instant === '1') {
    // instant play: auto-spin once after mount (keeps setup-free flow snappy)
    setTimeout(() => {
      if (scope.alive && !W.spinning && state.chips >= W.bet) spin();
    }, 120);
  }

  return {
    name: 'lucky-wheel',
    requestExit: () => ctx.go('#/lobby'),
    destroy() {
      cancelAnimationFrame(W.rafId);
      scope.destroy();
    },
    debug() {
      return {
        screen: 'lucky-wheel',
        phase: W.phase,
        preset: W.preset,
        bet: W.bet,
        chips: state.chips,
        segments: preset().segments.slice(),
        spinning: W.spinning,
        lastResult: W.lastResult ? Object.assign({}, W.lastResult) : null,
        history: W.history.map((h) => h.mult),
        sessionNet: W.sessionNet,
      };
    },
  };
}
