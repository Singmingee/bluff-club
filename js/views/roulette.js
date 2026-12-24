// BLUFF CLUB v2.5 — 3D daily attendance roulette (#31270/#31463/#31485/#31496) · 1 free spin / day (00:00 KST)
import { icon } from '../core/icons.js?v=3.4.3';
import { esc, fmt, createScope } from '../core/util.js?v=3.4.3';
import { toast } from '../core/ui.js?v=3.4.3';
import { RouletteStage } from '../game3d/roulette.js?v=3.4.3';
import { disposeHomeStage } from '../game3d/home.js?v=3.4.3';
import { ROULETTE_SEGMENTS, rollRoulette, rouletteOdds, rouletteOdds as _odds } from '../core/rewards.js?v=3.4.3';
import { msUntilKstMidnight, fmtCountdown, RARITY } from '../core/shop.js?v=3.4.3';

export function mountRoulette(root, ctx) {
  const { state, audio } = ctx;
  const scope = createScope();
  try { disposeHomeStage(); } catch (_) {}
  audio.startAmbience();
  audio.startHomeBgm();
  let stage = null;
  let lastPrize = null;
  let spinning = false;

  function oddsHTML() {
    const odds = rouletteOdds();
    const rows = odds.map((o) => {
      const seg = ROULETTE_SEGMENTS[o.index];
      let rar = '';
      let cls = 'chips';
      if (seg.type === 'item') {
        const cat = seg.cat;
        if (cat === 'mask') cls = 'mask';
        else if (cat === 'gunmodel') cls = 'gun';
        else if (cat === 'title') cls = 'title';
        else cls = 'skin';
      }
      const pct = o.pct >= 1 ? o.pct.toFixed(1) : o.pct.toFixed(2);
      let nm = seg.short;
      let tag = '';
      if (seg.type === 'item' && seg.title) tag = '한정 칭호';
      else if (seg.type === 'item' && RARITY_BY_SEG[seg.id]) tag = RARITY[RARITY_BY_SEG[seg.id]].kr;
      return `<li class="rl-odd-item ${cls}"><span class="rl-odd-nm">${esc(nm)}</span>${tag ? `<span class="rl-odd-tag">${tag}</span>` : ''}<b class="tabular">${pct}%</b></li>`;
    }).join('');
    return rows;
  }
  const RARITY_BY_SEG = { mask_hannya: 'mythic', gun_winchester: 'mythic', gun_r870: 'epic', mask_samurai: 'epic', mask_oni_metallic: 'rare', gun_benelli: 'rare', gun_tactical: 'rare', mask_gas_skull: 'rare', mask_gas_clown: 'rare' };

  function render() {
    if (!scope.alive) return;
    // v2.5 fix: innerHTML rebuild detaches the old canvas → dispose & recreate the 3D stage on every render
    if (stage) { try { stage.destroy(); } catch (_) {} stage = null; }
    const avail = state.rouletteAvailable();
    const streak = state.rouletteStreak();
    const owned = state.profile.shop.owned;
    const limitedOwned = (owned.title || []).filter((id) => ['fate_gambler', 'cellar_ghost', 'gold_hand', 'roulette_ruler'].includes(id)).length;
    root.innerHTML = `
    <section class="roulette screen-roulette" data-screen="roulette">
      <div class="gbar rl-bar sticky-bar">
        <button class="btn btn-ghost btn-sm gbar-back mg-home" type="button" data-act="back">${icon('arrowLeft', 14)} <span>홈으로</span></button>
        <div class="gbar-title"><span class="en">DAILY ROULETTE</span><small>3D 일일 출석 룰렛 · 매일 00:00 KST 초기화</small></div>
        <span class="gbar-chips">${icon('coin', 13)} <b class="tabular">${fmt(state.chips)}</b></span>
      </div>
      <div class="rl-stage" id="rltStage">
        <div class="rl-veil"></div>
        <div class="rl-panel">
          <div class="rl-kicker en">${icon('sparkles', 12)} ATTENDANCE SPIN · 하루 1회 무료</div>
          <h1 class="rl-title en">DAILY <em>ROULETTE</em></h1>
          <p class="rl-sub">묵직하게 돌아가는 3D 룰렛 휠 — <b>3,000 ~ 60,000 CHIPS</b> · 전 스킨 잭팟(1회 1종, 초희귀 <b>0.1~0.5%</b>) · 룰렛 전용 한정 칭호 4종.</p>
          <div class="rl-stats">
            <span class="rl-stat"><small class="en">STREAK</small><b class="tabular" id="rlStreak">${streak}일 연속</b></span>
            <span class="rl-stat"><small class="en">LIMITED TITLES</small><b class="tabular">${limitedOwned}/4</b></span>
            <span class="rl-stat"><small class="en">RESET IN</small><b class="tabular" id="rlReset">${fmtCountdown(msUntilKstMidnight())}</b></span>
          </div>
          <div class="rl-action">
            ${avail
              ? `<button type="button" class="btn btn-gold btn-xl rl-spin" id="rlSpinBtn" data-act="spin"><span class="en">SPIN THE WHEEL</span><small>오늘의 행운 돌리기 ${icon('arrowRight', 12)}</small></button>`
              : `<div class="rl-done"><b class="en">${icon('check', 14)} TODAY'S SPIN COMPLETE</b><small>오늘의 출석 보상을 받았어요 — 내일 00:00 KST에 다시 도전!</small></div>`}
          </div>
          <div class="rl-result" id="rlResult" aria-live="polite"></div>
          <details class="rl-odds"><summary>${icon('help', 12)} 보상 확률표 · 연속 출석 시 고액·잭팟 확률 소폭 상승</summary><ul class="rl-odds-grid">${oddsHTML()}</ul></details>
        </div>
        ${state.isAdmin ? `<button type="button" class="rl-admin-retry" id="rlAdminRetry" data-act="admin-retry" title="관리자 테스트 스핀 — 하루 1회 제한을 무시하고 바로 다시 돌립니다">${icon('refresh', 13)} <span>다시 돌려보기</span></button>` : ''}
      </div>
    </section>`;
    // v3.2: admin retry button follows the live admin lock (unlock in the account popup → appears without a reload)
    const stageEl0 = root.querySelector('.rl-stage');
    const curRetry = root.querySelector('#rlAdminRetry');
    if (state.isAdmin && !curRetry && stageEl0) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'rl-admin-retry'; b.id = 'rlAdminRetry'; b.setAttribute('data-act', 'admin-retry');
      b.title = '관리자 테스트 스핀 — 하루 1회 제한을 무시하고 바로 다시 돌립니다';
      b.innerHTML = `${icon('refresh', 13)} <span>다시 돌려보기</span>`;
      stageEl0.appendChild(b);
    } else if (!state.isAdmin && curRetry) curRetry.remove();
    const stageHost = root.querySelector('#rltStage');
    if (stageHost && !stage) {
      const el = document.createElement('div');
      el.className = 'rl-canvas-wrap';
      stageHost.insertBefore(el, stageHost.firstChild);
      stage = new RouletteStage(el);
      stage.setSegments(ROULETTE_SEGMENTS); // v2.6 #32973: pocket capsules colored per segment type
      if (typeof window !== 'undefined') window.__BLUFF_ROULETTE_STAGE__ = stage; // QA capture hook
      stage.onReady = () => { if (lastPrize) showResult(lastPrize, true); };
    }
    if (lastPrize) showResult(lastPrize, true);
  }

  function showResult(prize, restored = false) {
    const el = root.querySelector('#rlResult');
    if (!el) return;
    if (prize.type === 'chips') {
      el.innerHTML = `<div class="rl-win chips"><small class="en">${restored ? 'TODAY\'S REWARD' : 'YOU WON'}</small><b>+${fmt(prize.amount)} CHIPS</b><span>${esc(prize.name)}${prize.substitute ? ' · 중복/완료 보상 전환' : ''}</span></div>`;
    } else {
      const thumb = prize.cat === 'title'
        ? `<span class="title-chip title-${esc(prize.itemId)}">${esc(prize.name)}</span>`
        : `<img src="assets/shop/${esc(prize.cat)}-${esc(prize.itemId)}.png" alt="${esc(prize.name)}" draggable="false">`;
      const rk = RARITY[prize.rarity] || RARITY.common;
      // v2.5: only rare+ / limited titles read as JACKPOT — a common CRT skin reads "COMMON SKIN"
      const isJackpot = !!prize.title || (prize.rarity && prize.rarity !== 'common');
      el.innerHTML = `<div class="rl-win item ${esc(prize.rarity || 'common')}"><small class="en">${esc(rk.en)} ${isJackpot ? 'JACKPOT' : 'SKIN'} · ${restored ? 'TODAY\'S REWARD' : 'YOU WON'}</small><div class="rl-win-thumb">${thumb}</div><b>${esc(prize.name)}</b><span>${prize.title ? '룰렛 전용 한정 칭호 — 상점 구매 불가!' : '상점 스킨 획득 — 프로필/상점에서 장착하세요!'}</span></div>`;
    }
  }

  async function doSpin(bypass = false) {
    if (spinning) return null;
    const adminBypass = !!bypass && state.isAdmin; // v3.1 #35743: manager-only test spin (never for normal users)
    const availBefore = state.rouletteAvailable();
    if (!adminBypass && !availBefore) { toast('오늘의 출석 룰렛은 이미 참여했어요 — 내일 00:00 KST에 다시!', 'warn'); audio.error(); return null; }
    if (!stage || !stage.ready) { toast('룰렛 휠을 불러오는 중… 잠시만요!', ''); return null; }
    spinning = true;
    const btn = root.querySelector('#rlSpinBtn');
    if (btn) { btn.disabled = true; btn.classList.add('spinning'); }
    const rbtn = root.querySelector('#rlAdminRetry');
    if (rbtn) { rbtn.disabled = true; }
    audio.unlock();
    const { segIndex, prize } = rollRoulette(state);
    // streak counted for the NEXT spin's weighting — commit streak after the result is applied
    const prevDay = (state.profile.roulette && state.profile.roulette.last) || null;
    audio.rouletteSpin(3.4);
    let lastTickP = -1;
    await stage.spinTo(segIndex, ROULETTE_SEGMENTS.length, 3.4, (p) => {
      // v2.5 fix: pace ticks in spin-time (p) instead of wall clock so they stay locked to the wheel even when
      // frames drop — dense ratchet while it's fast, sparse clicks as it settles on the landing pocket.
      const minDp = 0.014 + p * 0.05;
      if (p - lastTickP >= minDp) { lastTickP = p; audio.mechTick(0.85 + p * 0.7); }
    });
    audio.mechClunk();
    // v2.6 #32973: wheel settled → the winning pocket capsule pops up ("톡") before the result card is revealed
    try { await stage.revealWinner(segIndex, 900); } catch (_) {}
    // apply reward — v2.5 #32502: no particles / confetti / flash effects on the wheel result (clean, restrained card only)
    if (prize.type === 'chips') {
      state.grant(prize.amount, 'bonus', '출석 룰렛 · ' + prize.name);
      audio.cashout();
    } else {
      state.grantItem(prize.cat, prize.itemId, '출석 룰렛 잭팟 · ' + prize.name);
      if (prize.type === 'item' && prize.title) { /* title only — user equips in profile */ }
      audio.win();
      toast(`${prize.name} 획득!`, 'gold', 3000);
    }
    // admin retry after today's spin: keep the daily record untouched (test spin only); otherwise record the attendance
    const streakNow = (adminBypass && !availBefore) ? state.rouletteStreak() : state.commitRouletteSpin(prevDay);
    lastPrize = prize;
    spinning = false;
    render();
    return { segIndex, prize, streak: streakNow, chips: state.chips, adminTest: adminBypass };
  }

  scope.on(root, 'click', (e) => {
    audio.unlock();
    if (e.target.closest('#rlAdminRetry')) { if (!state.isAdmin) return; audio.click(); doSpin(true); return; }
    const act = e.target.closest('[data-act]');
    if (!act || act.disabled) return;
    const a = act.getAttribute('data-act');
    if (a === 'back') { audio.click(); ctx.go('#/lobby'); }
    else if (a === 'spin') { audio.click(); doSpin(false); }
    else if (a === 'admin-retry') { if (!state.isAdmin) return; audio.click(); doSpin(true); }
  });
  scope.on(root, 'keydown', () => {});
  scope.on(window, 'bluff:admin-change', () => { try { render(); } catch (_) {} });
  const timer = setInterval(() => {
    const el = root.querySelector('#rlReset');
    if (el) el.textContent = fmtCountdown(msUntilKstMidnight());
  }, 1000);
  scope.add(() => clearInterval(timer));

  render();
  // restore today's prize banner if already spun (from history)
  try {
    const h = (state.profile.history || []).find((x) => x && x.game === 'roulette' && String(x.note || '').includes('출석 룰렛'));
    if (h && !state.rouletteAvailable()) {
      const m = String(h.note || '').match(/\+?([\d,]+)\s*CHIPS/);
      if (m) { lastPrize = { type: 'chips', amount: Number(m[1].replace(/,/g, '')) || 0, name: h.note }; }
    }
  } catch (_) {}

  return {
    name: 'roulette',
    destroy() {
      if (stage) { try { stage.destroy(); } catch (_) {} }
      scope.destroy();
    },
    debug() {
      return { screen: 'roulette', available: state.rouletteAvailable(), streak: state.rouletteStreak(), spinning, stageReady: !!(stage && stage.ready), lastPrize, adminRetry: state.isAdmin && !!root.querySelector('#rlAdminRetry') };
    },
  };
}

// QA hook: lets the automated test call the real spin directly
if (typeof window !== 'undefined') {
  window.__BLUFF_ROULETTE__ = {
    spin: async () => {
      const v = window.__bluff && window.__bluff.getView && window.__bluff.getView();
      const btn = document.querySelector('#rlSpinBtn');
      if (btn && !btn.disabled) { btn.click(); return true; }
      return false;
    },
  };
}
