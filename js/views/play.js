// BLUFF CLUB — PLAY hub (#/play): 5-game selector with spacious 3+2 cards.
// Korean title big first, small English subtitle, crisp icon badge, quick rules & instant play.

import { icon } from '../core/icons.js';
import { esc, fmt, createScope } from '../core/util.js';
import { GAMES } from '../games-config.js';

export function mountPlay(root, ctx) {
  const { state, audio } = ctx;
  const scope = createScope();

  const cardsHTML = GAMES.map((g, i) => {
    return `<article class="gcard" data-game="${g.id}" style="--accent:${g.accent}; --accent2:${g.accent2};">
      <div class="gcard-top">
        <span class="gcard-idx en tabular">${g.no}</span>
        <span class="gcard-emblem">${icon(g.icon, 34)}</span>
      </div>
      <div class="gcard-txt">
        <h3 class="gcard-kr-title">${esc(g.kr)}</h3>
        <div class="gcard-en en">${esc(g.en)}</div>
        <div class="gcard-tagline"><span class="gcard-tag">${esc(g.tag)}</span></div>
        <p class="gcard-desc">${esc(g.desc)}</p>
      </div>
      <div class="gcard-record tabular" data-record="${g.id}"></div>
      <div class="gcard-cta">
        <button class="btn btn-gold gcard-play" type="button" data-play="${g.id}">플레이 ${icon('arrowRight', 14)}</button>
        <button class="btn btn-ghost gcard-instant" type="button" data-instant="${g.id}" title="바로 시작 (기본 설정)" aria-label="${esc(g.kr)} 바로 시작">${icon('bolt', 13)}<span>바로</span></button>
        <button class="btn btn-ghost gcard-rules" type="button" data-rules="${g.id}" title="게임 규칙 보기" aria-label="${esc(g.kr)} 규칙">${icon('help', 14)}<span>규칙</span></button>
      </div>
    </article>`;
  }).join('');

  root.innerHTML = `
    <section class="play screen-play">
      <div class="gbar">
        <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="back">${icon('arrowLeft', 14)} <span>LOBBY</span></button>
        <div class="gbar-title"><span class="en">PLAY · AI</span><small>대전 · 5종 심리전 아케이드</small></div>
        <span class="gbar-chips">${icon('coin', 13)} <b class="tabular">${fmt(state.chips)}</b></span>
      </div>
      <div class="play-hero">
        <div class="hero-kicker">${icon('spade', 11)} CHOOSE YOUR GAME · 게임 선택</div>
        <h1 class="play-h1 en">HIGH STAKES <em>대전</em></h1>
        <p class="play-sub">5종 심리전 아케이드 — 게임을 고르고 AI 상대와 바로 승부하세요. 100% 가상 칩.</p>
      </div>
      <div class="play-grid" id="playGrid">${cardsHTML}</div>
      <p class="lobby-foot">BLUFF CLUB v1.1 · 100% 가상 칩 전용 — 실제 화폐·충전·환전·거래 없음</p>
    </section>`;

  function updateRecords() {
    for (const g of GAMES) {
      const el = root.querySelector(`[data-record="${g.id}"]`);
      if (el) el.textContent = g.record(state.stats[g.id]);
    }
  }
  const chipsEl = root.querySelector('.gbar-chips b');
  function updateChips() {
    if (chipsEl) chipsEl.textContent = fmt(state.chips);
  }

  scope.on(root, 'click', (e) => {
    audio.unlock();
    const rulesBtn = e.target.closest('[data-rules]');
    if (rulesBtn) {
      e.stopPropagation();
      audio.click();
      if (typeof ctx.openRules === 'function') ctx.openRules(rulesBtn.getAttribute('data-rules'));
      return;
    }
    const instant = e.target.closest('[data-instant]');
    if (instant) {
      e.stopPropagation();
      const id = instant.getAttribute('data-instant');
      audio.click();
      ctx.go(`#/${id}?instant=1`);
      return;
    }
    const play = e.target.closest('[data-play]');
    if (play) {
      audio.click();
      ctx.go(`#/${play.getAttribute('data-play')}`);
      return;
    }
    const back = e.target.closest('[data-act="back"]');
    if (back) {
      audio.click();
      ctx.go('#/lobby');
      return;
    }
    const card = e.target.closest('.gcard[data-game]');
    if (card) {
      audio.click();
      ctx.go(`#/${card.getAttribute('data-game')}`);
    }
  });

  updateRecords();
  const unsub = state.subscribe(() => {
    updateRecords();
    updateChips();
  });
  scope.add(unsub);

  return {
    name: 'play',
    destroy() {
      scope.destroy();
    },
    debug() {
      return { screen: 'play', count: GAMES.length, chips: state.chips };
    },
  };
}
