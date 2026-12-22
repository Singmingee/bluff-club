// BLUFF CLUB v2.5 — Dedicated Setup Lobby (#/play) for the 3D Buckshot Roulette table.
// Clean dark-gold waiver card over the live 3D basement feed:
//   · REAL signature step (#31596): draw with finger/mouse OR type your name → animated ink signature → stamp → enter
//   · difficulty incl. HARDCORE unlock (#31724) with reward multipliers (#31746) + ENDLESS mode (#31735)

import { icon } from '../core/icons.js';
import { esc, fmt, createScope } from '../core/util.js';
import { GAMES } from '../games-config.js';
import { mountHomeStage } from '../game3d/home.js';

const GAME = GAMES[0];
const ANTES = [100, 250, 500, 1000];
const DIFFS = [
  { id: 'easy', kr: '쉬움', en: 'EASY', mult: 0.8, desc: '딜러가 자주 실수 · 탄 카운팅 안 함' },
  { id: 'normal', kr: '보통', en: 'NORMAL', mult: 1.0, desc: '균형 심리전 · 완벽 콤보는 가끔' },
  { id: 'hard', kr: '어려움', en: 'HARD', mult: 1.5, desc: '확률 추적 · 도구 콤보 최적화' },
  { id: 'hardcore', kr: '하드코어', en: 'HARDCORE', mult: 2.5, desc: '극한 계산형 AI · 반전기/스틸칩 적극 활용', lock: true },
];
const PACES = [
  { id: 'slow', kr: '느리게', en: '1.55×', desc: '여유롭게 음미' },
  { id: 'normal', kr: '보통', en: '1.0×', desc: '표준 템포' },
  { id: 'fast', kr: '빠르게', en: '0.65×', desc: '빠른 진행' },
];

export function mountPlay(root, ctx) {
  const { state, audio } = ctx;
  const scope = createScope();
  let ante = state.ante;
  let diff = ['easy', 'normal', 'hard', 'hardcore'].includes(state.difficulty) ? state.difficulty : 'normal';
  if (diff === 'hardcore' && !state.hardcoreUnlocked()) diff = 'normal';
  let pace = state.pace;
  let endless = !!state.endless;
  let starting = false;
  let signed = false;

  function hardcoreProgressHTML() {
    const c = state.profile.diffCleared || {};
    const mk = (k, kr) => `<span class="wv-hc-step ${c[k] ? 'ok' : ''}">${esc(kr)} ${c[k] ? '✓' : '□'}</span>`;
    return `<span class="wv-hc-prog">${mk('easy', '쉬움')} ${mk('normal', '보통')} ${mk('hard', '어려움')}</span>`;
  }
  function diffBtn(d) {
    const locked = d.lock && !state.hardcoreUnlocked();
    return `<button type="button" class="seg-btn ${diff === d.id ? 'active' : ''} ${locked ? 'locked' : ''} ${d.lock ? 'hardcore' : ''}" data-diff="${d.id}" ${locked ? 'disabled aria-disabled="true"' : ''}>
      <b>${locked ? icon('lock', 11) : ''}${d.kr} <small class="en">${d.en}</small></b>
      <small>${esc(d.desc)}</small>
      <em class="wv-mult tabular">×${d.mult}</em>
      ${d.lock ? `<span class="wv-hc-lock">${locked ? icon('lock', 10) + ' 3단계 올클리어 해금' : '✓ 해금됨'} ${hardcoreProgressHTML()}</span>` : ''}
    </button>`;
  }

  root.innerHTML = `
    <section class="play setup-lobby setup-v2 setup-v25" data-screen="play">
      <div id="setupStageRoot" class="home-stage-root"></div>
      <div class="home-shade"></div>
      <div class="setup-content">
        <div class="gbar setup-gbar">
          <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
          <div class="gbar-title"><span class="en">PRE-GAME WAIVER</span><small>테이블 입장 서약서</small></div>
          <span class="gbar-chips">${icon('coin', 13)} <b class="tabular">${fmt(state.chips)}</b></span>
          <button class="icon-btn gbar-help" type="button" data-act="rules" aria-label="게임 방법">${icon('help', 18)}</button>
        </div>

        <div class="setup-card waiver-card">
          <div class="waiver-paper">
            <div class="wv-head">
              <span class="wv-stamp en">CONFIDENTIAL · TABLE 01</span>
              <button type="button" class="wv-help" data-act="rules" aria-label="게임 방법">?</button>
            </div>
            <h1 class="wv-title en">GENERAL RELEASE<br>OF LIABILITY</h1>
            <p class="wv-sub"><b>벅샷 룰렛 3D</b> · 입장 전 아래 조건을 확인하고 <b>실제 이름으로 서명</b>하세요. 100% 가상 칩이며 실제 총기·폭력·도박은 없습니다.</p>

            <div class="wv-block">
              <span class="wv-label en">01 · ENTRY STAKE / 판돈</span>
              <div class="seg wv-seg" id="anteSeg">
                ${ANTES.map((a) => `<button type="button" class="seg-btn ${ante === a ? 'active' : ''}" data-ante="${a}" ${state.chips < a ? 'disabled' : ''}>
                  <b class="tabular">${fmt(a)}</b><small>${a === 100 ? '가볍게' : a === 250 ? '기본' : a === 500 ? '고액' : '올인급'}</small>
                </button>`).join('')}
              </div>
              <p class="wv-line"></p>
            </div>

            <div class="wv-block">
              <span class="wv-label en">02 · DEALER AI / 난이도 <small class="wv-mult-note">난이도별 보상 배수 (클리어 상금에 적용)</small></span>
              <div class="seg wv-seg wv-seg-diff" id="diffSeg">
                ${DIFFS.map(diffBtn).join('')}
              </div>
            </div>

            <div class="wv-block">
              <span class="wv-label en">03 · MODE / 모드</span>
              <div class="wv-mode-row">
                <button type="button" class="wv-mode-btn ${!endless ? 'active' : ''}" data-endless="0">
                  <b class="en">3 ROUNDS</b><small>기본 3라운드 → 더블 오어 낫싱</small>
                </button>
                <button type="button" class="wv-mode-btn endless ${endless ? 'active' : ''}" data-endless="1">
                  <b class="en">${icon('bolt', 12)} ENDLESS ∞</b><small>스테이지 무한 도전 · 클리어마다 상금 ×1.5 · 최고 ${state.bestStage} STAGE</small>
                </button>
              </div>
            </div>

            <div class="wv-block">
              <span class="wv-label en">04 · GAME SPEED / 템포</span>
              <div class="seg wv-seg" id="paceSeg">
                ${PACES.map((p) => `<button type="button" class="seg-btn ${pace === p.id ? 'active' : ''}" data-pace="${p.id}">
                  <b>${p.kr} <small class="en">${p.en}</small></b><small>${esc(p.desc)}</small>
                </button>`).join('')}
              </div>
            </div>

            <div class="wv-rules-mini">
              <span><b>R1</b> HP 2 · 도구 2</span>
              <span><b>R2</b> HP 4 · 도구 3</span>
              <span><b>R3</b> HP 6 · 도구 4 · 제세동기 오프라인</span>
              <button type="button" class="wv-more" data-act="rules">${icon('help', 12)} 전체 규칙 보기</button>
            </div>

            <div class="wv-items-line">${icon('gift', 13)} <span>도구 8종 — 돋보기 · 음료 캔 · 수갑 · 쇠톱 · 구급함 · 반전기 · 예언폰 · 스틸칩</span></div>

            <div class="wv-block wv-sign-block" id="wvSignBlock">
              <span class="wv-label en">05 · SIGNATURE / 서명란 <small class="wv-sign-req">필수 · 직접 그리거나 이름을 입력하세요</small></span>
              <div class="wv-sign-wrap">
                <canvas id="wvSigPad" width="720" height="200" aria-label="서명 패드"></canvas>
                <span class="wv-sign-ph" id="wvSignPh">여기에 손가락/마우스로 서명</span>
                <div class="wv-sign-stamp" id="wvSignStamp" aria-live="polite"></div>
              </div>
              <div class="wv-sign-row">
                <input type="text" class="wv-sign-input" id="wvSignName" maxlength="12" placeholder="이름 입력 (예: ${esc(state.nickname)})" value="" autocomplete="off" spellcheck="false" aria-label="이름 입력">
                <button type="button" class="btn btn-ghost btn-sm" id="wvSignTypeBtn">${icon('edit', 12)} 이름으로 사인</button>
                <button type="button" class="btn btn-ghost btn-sm" id="wvSignClearBtn">지우기</button>
              </div>
              <p class="wv-sign-status" id="wvSignStatus">서명을 완료하면 입장 버튼이 활성화됩니다.</p>
            </div>

            <div class="wv-actions">
              <button type="button" class="btn btn-gold btn-xl wv-start" data-act="start" id="wvStartBtn" disabled>
                <span class="en">SIGN &amp; ENTER</span><small>서명 완료 후 게임 시작 ▶</small>
              </button>
              <button type="button" class="btn btn-ghost" data-act="back">${icon('arrowLeft', 14)} 돌아가기</button>
            </div>
            <div class="wv-foot">
              <span>내 기록 · ${esc(GAME.record(state.stats[GAME.id]))} · 최고 ENDLESS ${state.bestStage} STAGE</span>
              <button type="button" class="hv2-credit" data-act="credits">${icon('sparkles', 11)} 크레딧</button>
            </div>
          </div>
        </div>
      </div>
    </section>`;

  const stage = mountHomeStage(root.querySelector('#setupStageRoot'));

  // ---------------- signature pad (#31596) ----------------
  const pad = root.querySelector('#wvSigPad');
  const padCtx = pad ? pad.getContext('2d') : null;
  const phEl = root.querySelector('#wvSignPh');
  const stampEl = root.querySelector('#wvSignStamp');
  const nameInp = root.querySelector('#wvSignName');
  const statusEl = root.querySelector('#wvSignStatus');
  const startBtn = root.querySelector('#wvStartBtn');
  let hasDrawing = false;
  let drawing = false;
  let lastPt = null;
  let strokeCount = 0;

  function padPos(e) {
    const r = pad.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * pad.width, y: ((e.clientY - r.top) / r.height) * pad.height };
  }
  function padClear() {
    if (!padCtx) return;
    padCtx.clearRect(0, 0, pad.width, pad.height);
    hasDrawing = false;
    strokeCount = 0;
    signed = false;
    if (phEl) phEl.style.display = '';
    if (stampEl) { stampEl.innerHTML = ''; stampEl.classList.remove('show'); }
    updateSignState();
  }
  function padDown(e) {
    if (!padCtx || signed) return;
    drawing = true;
    lastPt = padPos(e);
    try { pad.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  }
  function padMove(e) {
    if (!drawing || !padCtx) return;
    const p = padPos(e);
    padCtx.strokeStyle = '#1a1712';
    padCtx.lineWidth = 4.2;
    padCtx.lineCap = 'round';
    padCtx.lineJoin = 'round';
    padCtx.beginPath();
    padCtx.moveTo(lastPt.x, lastPt.y);
    padCtx.lineTo(p.x, p.y);
    padCtx.stroke();
    lastPt = p;
    strokeCount += 1;
    e.preventDefault();
  }
  function padUp() {
    if (!drawing) return;
    drawing = false;
    if (strokeCount >= 8 && !hasDrawing) {
      hasDrawing = true;
      if (phEl) phEl.style.display = 'none';
      completeSign(null, true);
    }
  }
  if (pad) {
    pad.addEventListener('pointerdown', padDown);
    pad.addEventListener('pointermove', padMove);
    pad.addEventListener('pointerup', padUp);
    pad.addEventListener('pointercancel', padUp);
    pad.addEventListener('pointerleave', padUp);
  }

  // type-a-name auto signature: ink-sweep handwriting animation → stamp
  async function typeSignature(nameRaw) {
    const nm = String(nameRaw || '').trim();
    if (!nm) { if (statusEl) statusEl.textContent = '이름을 입력해 주세요.'; audio.error(); return false; }
    if (signed) return true;
    const off = document.createElement('canvas');
    off.width = pad.width; off.height = pad.height;
    const g = off.getContext('2d');
    g.fillStyle = '#171410';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const size = Math.max(72, Math.min(132, 560 / Math.max(3, [...nm].length)));
    g.font = `700 ${size}px "Gungsuh", "GungsuhChe", "Nanum Brush Script", "Galmuri11", cursive, serif`;
    g.fillText(nm.slice(0, 12), pad.width / 2, pad.height * 0.54);
    // ink reveal sweep left → right with a moving pen dot
    const t0 = performance.now();
    const dur = 650;
    audio.cardFlip();
    return new Promise((resolve) => {
      const step = () => {
        if (!scope.alive) { resolve(false); return; }
        const p = Math.min(1, (performance.now() - t0) / dur);
        const e = 1 - Math.pow(1 - p, 2.2);
        padCtx.clearRect(0, 0, pad.width, pad.height);
        const cut = Math.floor(pad.width * e);
        padCtx.drawImage(off, 0, 0, cut, pad.height, 0, 0, cut, pad.height);
        if (p < 1) {
          padCtx.beginPath();
          padCtx.arc(cut, pad.height * 0.54 + Math.sin(p * 30) * 6, 5, 0, Math.PI * 2);
          padCtx.fillStyle = '#7a1c1c';
          padCtx.fill();
          requestAnimationFrame(step);
        } else {
          padCtx.drawImage(off, 0, 0);
          hasDrawing = true;
          if (phEl) phEl.style.display = 'none';
          completeSign(nm, false);
          resolve(true);
        }
      };
      requestAnimationFrame(step);
    });
  }

  function completeSign(name, drawn) {
    signed = true;
    const shown = name || nameInp.value.trim() || state.nickname;
    if (stampEl) {
      stampEl.innerHTML = `SIGNED <b>${esc(shown)}</b> <small>TABLE 01 · ACCEPTED</small>`;
      stampEl.classList.remove('show');
      void stampEl.offsetWidth;
      stampEl.classList.add('show');
    }
    try { audio.cuff(); audio.cardFlip(); } catch (_) {}
    if (statusEl) statusEl.innerHTML = `✓ 서명 완료 — <b>${esc(shown)}</b>. 이제 [SIGN &amp; ENTER]로 테이블에 입장하세요!`;
    updateSignState();
  }

  function updateSignState() {
    if (startBtn) {
      const affordable = state.chips >= ante || state.chips >= 100;
      startBtn.disabled = !signed || !affordable;
      startBtn.classList.toggle('ready', signed);
    }
  }

  root.querySelector('#wvSignTypeBtn')?.addEventListener('click', () => {
    audio.unlock(); audio.click();
    const nm = (nameInp.value || state.nickname || '').trim();
    if (!signed) typeSignature(nm);
  });
  root.querySelector('#wvSignClearBtn')?.addEventListener('click', () => {
    audio.unlock(); audio.click();
    padClear();
    if (statusEl) statusEl.textContent = '서명을 완료하면 입장 버튼이 활성화됩니다.';
  });
  nameInp?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const b = root.querySelector('#wvSignTypeBtn');
      if (b) b.click();
    }
  });

  function refreshSetup() {
    root.querySelectorAll('[data-ante]').forEach((b) => {
      const a = Number(b.getAttribute('data-ante'));
      b.classList.toggle('active', a === ante);
      b.disabled = state.chips < a;
    });
    root.querySelectorAll('[data-diff]').forEach((b) => {
      const d = b.getAttribute('data-diff');
      const locked = d === 'hardcore' && !state.hardcoreUnlocked();
      b.classList.toggle('active', d === diff && !locked);
      b.disabled = locked;
      if (d === 'hardcore') {
        b.classList.toggle('locked', locked);
        const lockSpan = b.querySelector('.wv-hc-lock');
        if (lockSpan) lockSpan.innerHTML = `${locked ? icon('lock', 10) + ' 3단계 올클리어 해금' : '✓ 해금됨'} ${hardcoreProgressHTML()}`;
      }
    });
    root.querySelectorAll('[data-pace]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-pace') === pace));
    root.querySelectorAll('[data-endless]').forEach((b) => b.classList.toggle('active', (b.getAttribute('data-endless') === '1') === endless));
    const dInfo = DIFFS.find((x) => x.id === diff) || DIFFS[1];
    const line = root.querySelector('.wv-line');
    if (line) {
      line.innerHTML = endless
        ? `무한 모드 <b>ENDLESS</b> · 클리어할 때마다 상금 <b>×1.5</b> · 기본 배수 <b>×${dInfo.mult}</b> (${esc(dInfo.kr)}) · 쓰러지면 전액 몰수!`
        : `시작 상금 <b class="tabular">${fmt(Math.round(ante * 2 * dInfo.mult))}</b> CHIPS (${esc(dInfo.kr)} ×${dInfo.mult}) · R3 클리어 후 <b>DOUBLE OR NOTHING</b>으로 ×2 무제한 도전!`;
    }
    updateSignState();
  }

  scope.on(root, 'click', (e) => {
    audio.unlock();
    const anteBtn = e.target.closest('[data-ante]');
    if (anteBtn && !anteBtn.disabled) {
      audio.click();
      ante = Number(anteBtn.getAttribute('data-ante'));
      state.setAnte(ante);
      refreshSetup();
      return;
    }
    const diffBtnEl = e.target.closest('[data-diff]');
    if (diffBtnEl) {
      const picking = diffBtnEl.getAttribute('data-diff');
      if (picking === 'hardcore' && !state.hardcoreUnlocked()) {
        audio.error();
        ctx.toast('하드코어는 쉬움 · 보통 · 어려움을 모두 클리어해야 해금됩니다!', 'warn', 2400);
        return;
      }
      audio.click();
      diff = picking;
      state.setDifficulty(diff);
      refreshSetup();
      return;
    }
    const paceBtn = e.target.closest('[data-pace]');
    if (paceBtn) {
      audio.click();
      pace = paceBtn.getAttribute('data-pace');
      state.setPace(pace);
      refreshSetup();
      return;
    }
    const endBtn = e.target.closest('[data-endless]');
    if (endBtn) {
      audio.click();
      endless = endBtn.getAttribute('data-endless') === '1';
      state.setEndless(endless);
      refreshSetup();
      return;
    }
    const act = e.target.closest('[data-act]');
    if (!act || act.disabled) return;
    const a = act.getAttribute('data-act');
    if (a === 'back') {
      audio.click();
      stage.scene ? stage.glide(() => scope.alive && ctx.go('#/lobby'), 0.6) : ctx.go('#/lobby');
    } else if (a === 'rules') {
      audio.click();
      ctx.openRules('buckshot');
    } else if (a === 'credits') {
      audio.click();
      if (typeof ctx.openCredits === 'function') ctx.openCredits();
    } else if (a === 'start') {
      if (starting) return;
      if (!signed) {
        // v2.5 #31596: no signature → no entry. If a name is typed, animate the signature, else focus the pad.
        const typed = (nameInp.value || '').trim();
        if (typed) {
          typeSignature(typed).then((ok) => { if (ok) { root.querySelector('#wvStartBtn')?.click(); } });
          return;
        }
        audio.error();
        ctx.toast('서명이 필요해요 — 서명란에 손으로 그리거나 이름을 입력해 [이름으로 사인]을 눌러 주세요.', 'warn', 2600);
        const blk = root.querySelector('#wvSignBlock');
        if (blk) blk.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (nameInp) nameInp.focus();
        return;
      }
      if (state.chips < ante) {
        audio.error();
        ctx.toast('칩이 부족해요 — 판돈을 낮추거나 로비에서 일일 보너스를 받아가세요.', 'warn');
        return;
      }
      starting = true;
      audio.cashout();
      audio.shellRack();
      const paper = root.querySelector('.waiver-paper');
      if (paper && !paper.querySelector('.wv-signed-final')) {
        const sig = document.createElement('div');
        sig.className = 'wv-signed wv-signed-final en';
        sig.innerHTML = `SIGNED · ${esc(state.nickname)} <small>TABLE 01 · ACCEPTED</small>`;
        paper.appendChild(sig);
      }
      const btn = root.querySelector('[data-act="start"]');
      if (btn) btn.disabled = true;
      setTimeout(() => {
        if (!scope.alive) return;
        stage.glide(() => {
          if (!scope.alive) return;
          ctx.go(`#/buckshot?ante=${ante}&diff=${diff}&speed=${pace}&endless=${endless ? '1' : '0'}&instant=1`);
        }, 0.85);
      }, 520);
      setTimeout(() => { starting = false; }, 2600);
    }
  });

  audio.startAmbience();
  audio.startHomeBgm();
  refreshSetup();

  return {
    name: 'play',
    destroy() {
      stage.destroy();
      scope.destroy();
    },
    debug() {
      return { screen: 'play', ante, diff, pace, endless, signed, hasDrawing, chips: state.chips, scene3d: stage.scene ? { ready: stage.scene.ready, loaded: stage.scene.loaded, errors: stage.scene.errors } : null };
    },
  };
}
