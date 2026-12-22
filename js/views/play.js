// BLUFF CLUB v2.0 — Dedicated Setup Lobby (#/play) for the 3D Buckshot Roulette table.
// Clean dark-gold waiver card over the live 3D basement feed: rules ?, Ante/Bet, AI difficulty, game speed.

import { icon } from '../core/icons.js';
import { esc, fmt, createScope } from '../core/util.js';
import { GAMES } from '../games-config.js';
import { mountHomeStage } from '../game3d/home.js';

const GAME = GAMES[0];
const ANTES = [100, 250, 500, 1000];
const DIFFS = [
  { id: 'easy', kr: '쉬움', en: 'EASY', desc: '딜러가 가끔 실수·도구를 놓침' },
  { id: 'normal', kr: '보통', en: 'NORMAL', desc: '균형 잡힌 심리전' },
  { id: 'hard', kr: '어려움', en: 'HARD', desc: '확률 추적·도구 콤보 최적화' },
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
  let diff = state.difficulty;
  let pace = state.pace;
  let starting = false;

  root.innerHTML = `
    <section class="play setup-lobby setup-v2" data-screen="play">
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
            <p class="wv-sub"><b>벅샷 룰렛 3D</b> · 입장 전 아래 조건을 확인하세요. 100% 가상 칩이며 실제 총기·폭력·도박은 없습니다.</p>

            <div class="wv-block">
              <span class="wv-label en">01 · ENTRY STAKE / 판돈</span>
              <div class="seg wv-seg" id="anteSeg">
                ${ANTES.map((a) => `<button type="button" class="seg-btn ${ante === a ? 'active' : ''}" data-ante="${a}" ${state.chips < a ? 'disabled' : ''}>
                  <b class="tabular">${fmt(a)}</b><small>${a === 100 ? '가볍게' : a === 250 ? '기본' : a === 500 ? '고액' : '올인급'}</small>
                </button>`).join('')}
              </div>
              <p class="wv-line">시작 상금 <b class="tabular">${fmt(ante * 2)}</b> CHIPS · R3 클리어 후 <b>DOUBLE OR NOTHING</b>으로 ×2 무한 도전!</p>
            </div>

            <div class="wv-block">
              <span class="wv-label en">02 · DEALER AI / 난이도</span>
              <div class="seg wv-seg" id="diffSeg">
                ${DIFFS.map((d) => `<button type="button" class="seg-btn ${diff === d.id ? 'active' : ''}" data-diff="${d.id}">
                  <b>${d.kr} <small class="en">${d.en}</small></b><small>${esc(d.desc)}</small>
                </button>`).join('')}
              </div>
            </div>

            <div class="wv-block">
              <span class="wv-label en">03 · GAME SPEED / 템포</span>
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

            <div class="wv-actions">
              <button type="button" class="btn btn-gold btn-xl wv-start" data-act="start" ${state.chips < ante && state.chips < 100 ? 'disabled' : ''}>
                <span class="en">GAME START</span><small>게임 시작 ▶</small>
              </button>
              <button type="button" class="btn btn-ghost" data-act="back">${icon('arrowLeft', 14)} 돌아가기</button>
            </div>
            <div class="wv-foot">
              <span>내 기록 · ${esc(GAME.record(state.stats[GAME.id]))}</span>
              <button type="button" class="hv2-credit" data-act="credits">${icon('sparkles', 11)} 크레딧</button>
            </div>
          </div>
        </div>
      </div>
    </section>`;

  const stage = mountHomeStage(root.querySelector('#setupStageRoot'));

  function refreshSetup() {
    root.querySelectorAll('[data-ante]').forEach((b) => {
      const a = Number(b.getAttribute('data-ante'));
      b.classList.toggle('active', a === ante);
      b.disabled = state.chips < a;
    });
    root.querySelectorAll('[data-diff]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-diff') === diff));
    root.querySelectorAll('[data-pace]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-pace') === pace));
    const line = root.querySelector('.wv-line');
    if (line) line.innerHTML = `시작 상금 <b class="tabular">${fmt(ante * 2)}</b> CHIPS · R3 클리어 후 <b>DOUBLE OR NOTHING</b>으로 ×2 무한 도전!`;
    const startBtn = root.querySelector('[data-act="start"]');
    if (startBtn) startBtn.disabled = state.chips < ante && state.chips < 100;
  }

  function flashNext() {
    const card = root.querySelector('.waiver-card');
    if (!card) return;
    card.classList.remove('flash');
    void card.offsetWidth;
    card.classList.add('flash');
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
    const diffBtn = e.target.closest('[data-diff]');
    if (diffBtn) {
      audio.click();
      diff = diffBtn.getAttribute('data-diff');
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
      if (state.chips < ante) {
        audio.error();
        ctx.toast('칩이 부족해요 — 판돈을 낮추거나 로비에서 일일 보너스를 받아가세요.', 'warn');
        return;
      }
      starting = true;
      audio.cashout();
      audio.shellRack();
      // diegetic waiver signing stamp before the camera glides into the table
      const paper = root.querySelector('.waiver-paper');
      if (paper && !paper.querySelector('.wv-signed')) {
        const sig = document.createElement('div');
        sig.className = 'wv-signed en';
        sig.innerHTML = `SIGNED · ${esc(state.nickname)} <small>TABLE 01 · ACCEPTED</small>`;
        paper.appendChild(sig);
      }
      const btn = root.querySelector('[data-act="start"]');
      if (btn) btn.disabled = true;
      setTimeout(() => {
        if (!scope.alive) return;
        stage.glide(() => {
          if (!scope.alive) return;
          ctx.go(`#/buckshot?ante=${ante}&diff=${diff}&speed=${pace}&instant=1`);
        }, 0.85);
      }, 380);
      setTimeout(() => { starting = false; }, 2200);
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
      return { screen: 'play', ante, diff, pace, chips: state.chips, scene3d: stage.scene ? { ready: stage.scene.ready, loaded: stage.scene.loaded, errors: stage.scene.errors } : null };
    },
  };
}
