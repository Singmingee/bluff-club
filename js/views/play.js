// BLUFF CLUB v2.5 — Dedicated Setup Lobby (#/play) for the 3D Buckshot Roulette table.
// Clean dark-gold waiver card over the live 3D basement feed:
//   · v2.4 signing flow restored (v2.5 review: "이름은 전이 나음") — the waiver is stamped SIGNED · 닉네임 and the camera glides into the table
//   · difficulty incl. HARDCORE unlock (#31724) with reward multipliers (#31746) + ENDLESS mode (#31735)

import { icon } from '../core/icons.js?v=3.5.6';
import { esc, fmt, createScope } from '../core/util.js?v=3.5.6';
import { GAMES } from '../games-config.js?v=3.5.6';
import { mountHomeStage } from '../game3d/home.js?v=3.5.6';
import { todayChallenge, challengeClearedToday } from '../core/daily-challenge.js?v=3.5.6';
import { icon as ic } from '../core/icons.js?v=3.5.6';

const GAME = GAMES[0];
const ANTES = [100, 250, 500, 1000];
// v2.9 #34796: VIP 하이롤러 고액 테이블 — 일반 / VIP 50,000 / HIGH ROLLER 200,000 (승자 독식 ×2.0 × 난이도)
const TIERS = [
  { id: 'normal', en: 'GENERAL', kr: '일반 테이블', ante: 0, desc: '판돈 100~1,000 · 가볍게' },
  { id: 'vip', en: 'VIP 50K', kr: 'VIP 하이롤러', ante: 50000, desc: '입장료 50,000 · 승자 독식 ×2.0' },
  { id: 'high', en: 'HIGH ROLLER 200K', kr: 'HIGH ROLLER', ante: 200000, desc: '입장료 200,000 · 승자 독식 ×2.0' },
];
const TIER_ANTE = { vip: 50000, high: 200000 };
// v2.9.1 #35182/#35193: tier-forced difficulty — GENERAL = all free · VIP 50K = 어려움(HARD) 고정 · HIGH ROLLER 200K = 하드코어(HARDCORE) 고정
const TIER_DIFF = { normal: null, vip: 'hard', high: 'hardcore' };
// v3.5.6 — 난이도별 베팅 테이블 상한 잠금 (easy 500 · normal 1,000 · hard 50,000 · hardcore 200,000)
const DIFF_MAX_ANTE = { easy: 500, normal: 1000, hard: 50000, hardcore: 200000 };
const DIFF_KR = { easy: '쉬움', normal: '보통', hard: '어려움', hardcore: '하드코어' };
const ANTE_CAP_KR = { easy: '500', normal: '1,000', hard: 'VIP 50K', hardcore: 'HIGH ROLLER 200K' };
const neededDiffForAnte = (a) => (a >= 200000 ? 'hardcore' : a >= 50000 ? 'hard' : a >= 1000 ? 'normal' : 'easy');
const DIFFS = [
  { id: 'easy', kr: '쉬움', en: 'EASY', mult: 0.8, desc: '잦은 실수 · 단순 확률 · 도구 연계 최소 · 베팅 최대 500' },
  { id: 'normal', kr: '보통', en: 'NORMAL', mult: 1.0, desc: '기본 확률 판단 · 적당한 도구 활용 · 베팅 최대 1,000' },
  { id: 'hard', kr: '어려움', en: 'HARD', mult: 1.5, desc: '실수 극소 · 정보 도구 적극 활용 · 쇠톱/수갑 연계 · VIP 50K' },
  { id: 'hardcore', kr: '하드코어', en: 'HARDCORE', mult: 2.5, desc: '실수 0% · 최적 기댓값/킬각 · 도구 콤보 · HIGH ROLLER 200K', lock: true },
];
const PACES = [
  { id: 'slow', kr: '느리게', en: '1.55×', desc: '여유롭게 음미' },
  { id: 'normal', kr: '보통', en: '1.0×', desc: '표준 템포' },
  { id: 'fast', kr: '빠르게', en: '0.65×', desc: '빠른 진행' },
];

export function mountPlay(root, ctx, query = {}) {
  const { state, audio } = ctx;
  const scope = createScope();
  // v3.2 #36281: daily special-rule challenge toggle (from the home lobby badge: #/play?challenge=1)
  const dch = todayChallenge();
  const dchDone = challengeClearedToday(state);
  let challengeMode = query.challenge === '1' || query.challenge === 'ch';
  let ante = state.ante;
  let tier = state.tableTier;
  if (tier !== 'normal' && state.chips < (TIER_ANTE[tier] || 0)) tier = 'normal';
  const tierAnte = () => (tier === 'normal' ? ante : (TIER_ANTE[tier] || ante));
  let diff = ['easy', 'normal', 'hard', 'hardcore'].includes(state.difficulty) ? state.difficulty : 'normal';
  if (diff === 'hardcore' && !state.hardcoreUnlocked()) diff = 'normal';
  // v2.9.1 #35182/#35193: join with a VIP/HIGH ROLLER tier from the lobby → that tier's fixed difficulty is selected at once
  const forcedDiffOf = (t) => TIER_DIFF[t] || null;
  if (forcedDiffOf(tier)) diff = forcedDiffOf(tier);
  const hcLockedByTier = () => tier === 'high' && !state.hardcoreUnlocked();
  let pace = state.pace;
  let endless = !!state.endless;
  let starting = false;

  function hardcoreProgressHTML() {
    const c = state.profile.diffCleared || {};
    const mk = (k, kr) => `<span class="wv-hc-step ${c[k] ? 'ok' : ''}">${esc(kr)} ${c[k] ? icon('check', 9) : '—'}</span>`;
    return `<span class="wv-hc-prog">${mk('easy', '쉬움')} ${mk('normal', '보통')} ${mk('hard', '어려움')}</span>`;
  }
  function diffBtn(d) {
    const locked = d.lock && !state.hardcoreUnlocked();
    return `<button type="button" class="seg-btn ${diff === d.id ? 'active' : ''} ${locked ? 'locked' : ''} ${d.lock ? 'hardcore' : ''}" data-diff="${d.id}" ${locked ? 'disabled aria-disabled="true"' : ''}>
      <b>${locked ? icon('lock', 11) : ''}${d.kr} <small class="en">${d.en}</small></b>
      <small>${esc(d.desc)}</small>
      <em class="wv-mult tabular">×${d.mult}</em>
      ${d.lock ? `<span class="wv-hc-lock">${locked ? icon('lock', 10) + ' 3단계 올클리어 해금' : icon('check', 10) + ' 해금됨'} ${hardcoreProgressHTML()}</span>` : ''}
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
            <p class="wv-sub"><b>벅샷 룰렛 3D</b> · 입장 전 아래 조건을 확인하세요. 100% 가상 칩이며 실제 총기·폭력·도박은 없습니다.</p>

            <div class="wv-block wv-challenge-block">
              <span class="wv-label en">DAILY CHALLENGE · 오늘의 특수 룰 <small class="wv-mult-note">00:00 KST 회전 · 하루 1회 보상 · 재도전 가능</small></span>
              <button type="button" class="wv-challenge-card ${challengeMode ? 'active' : ''} ${dchDone ? 'done' : ''}" id="wvChallengeBtn" data-act="challenge-toggle" aria-pressed="${challengeMode ? 'true' : 'false'}">
                <span class="wvc-badge en">#${dch.no} · ${esc(dch.en)}</span>
                <b class="wvc-name">${esc(dch.name)}</b>
                <small class="wvc-line rule"><i>룰</i> ${esc(dch.rule)}</small>
                <small class="wvc-line counter"><i>대응 보정</i> ${esc(dch.counter)}</small>
                <span class="wvc-reward">${ic('trophy', 11)} 첫 클리어 <b>+${fmt(dch.reward)} CHIPS</b>${dch.rewardBoost ? ` (+${Math.round((dch.rewardBoost - 1) * 100)}%)` : ''} + 한정 칭호 ‘${esc(dch.titleName)}’${dchDone ? ' <em>· 오늘 보상 수령 완료</em>' : ''}</span>
                <span class="wvc-state" id="wvcState">${challengeMode ? '✓ 오늘의 챌린지 도전 중 — 다시 누르면 해제' : '눌러서 오늘의 챌린지 도전 켜기'}</span>
              </button>
            </div>

            <div class="wv-block">
              <span class="wv-label en">00 · TABLE TIER / 테이블 등급 <small class="wv-mult-note">VIP · HIGH ROLLER는 승자 독식 ×2.0 × 난이도</small></span>
              <div class="seg wv-seg wv-tier-seg" id="tierSeg">
                ${TIERS.map((t) => {
                  const afford = t.ante === 0 || state.chips >= t.ante;
                  return `<button type="button" class="seg-btn wv-tier-btn ${tier === t.id ? 'active' : ''} ${t.id !== 'normal' ? 'tier-' + t.id : ''}" data-tier="${t.id}" ${afford ? '' : 'disabled aria-disabled="true"'}>
                    <b class="en">${t.en}${afford ? '' : ' ' + icon('lock', 10)}</b><small>${esc(t.desc)}</small>${t.ante ? `<em class="wv-mult tabular">${fmt(t.ante)}</em>` : ''}
                  </button>`;
                }).join('')}
              </div>
            </div>

            <div class="wv-block">
              <span class="wv-label en">01 · ENTRY STAKE / 판돈 <small class="wv-mult-note" id="anteTierNote"></small></span>
              <div class="seg wv-seg" id="anteSeg">
                ${ANTES.map((a) => {
                  const capped = a > (DIFF_MAX_ANTE[diff] || 1000);
                  return `<button type="button" class="seg-btn ${ante === a && !capped ? 'active' : ''} ${capped ? 'ante-locked' : ''}" data-ante="${a}" ${(state.chips < a || capped) ? 'disabled' : ''} title="${capped ? `${esc(DIFF_KR[diff])} 난이도 베팅 상한 — ${esc(DIFF_KR[neededDiffForAnte(a)])} 이상 필요` : ''}">
                  <b class="tabular">${capped ? icon('lock', 11) : ''}${fmt(a)}</b><small>${capped ? esc(DIFF_KR[neededDiffForAnte(a)]) + ' 필요' : (a === 100 ? '가볍게' : a === 250 ? '기본' : a === 500 ? '고액' : '올인급')}</small>
                </button>`;
                }).join('')}
              </div>
              <p class="wv-line-note" id="wvAnteCapNote"></p>
              <p class="wv-line"></p>
              <p class="wv-poor" id="wvPoor" hidden></p>
            </div>

            <div class="wv-block">
              <span class="wv-label en">02 · DEALER AI / 난이도 <small class="wv-mult-note">난이도별 보상 배수 (클리어 상금에 적용)</small></span>
              <div class="seg wv-seg wv-seg-diff" id="diffSeg">
                ${DIFFS.map(diffBtn).join('')}
              </div>
              <p class="wv-diff-note" id="wvDiffNote" hidden></p>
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
              <span><b>R1</b> HP 2 · 도구 0</span>
              <span><b>R2</b> HP 4 · 도구 2</span>
              <span><b>R3</b> HP 6(4+흐릿 2) · 도구 4 · 전선 절단 → HP 1 고정</span>
              <button type="button" class="wv-more" data-act="rules">${icon('help', 12)} 전체 규칙 보기</button>
            </div>

            <div class="wv-items-line">${icon('gift', 13)} <span>스토리 도구 5종 — 돋보기 · 음료 캔 · 구급함 · 쇠톱 · 수갑 · DOUBLE OR NOTHING +4종(반전기 · 예언폰 · 스틸칩 · 유효기간 지난 약)</span></div>

            <div class="wv-actions">
              <button type="button" class="btn btn-gold btn-xl wv-start" data-act="start" ${state.chips < tierAnte() ? 'disabled' : ''}>
                <span class="en">GAME START</span><small>게임 시작 ${icon('arrowRight', 12)}</small>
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

  function refreshSetup() {
    // v3.2 #36281: challenge mode pins GENERAL tier · NORMAL difficulty · 3 rounds (honest symmetric balance)
    if (challengeMode) { tier = 'normal'; diff = 'normal'; endless = false; }
    const forced = forcedDiffOf(tier);
    if (forced) diff = forced; // v2.9.1 #35182/#35193: the tier's difficulty is always the selected one
    // v3.5.6 — 난이도별 베팅 상한: 난이도를 낮춰 현재 선택 판돈이 상한을 넘으면 최대 허용액으로 자동 하향 (강제 티어 난이도 확정 후)
    const anteCapNow = DIFF_MAX_ANTE[diff] || 1000;
    if (tier === 'normal' && !challengeMode && ante > anteCapNow) {
      const allowed = ANTES.filter((a) => a <= anteCapNow);
      ante = allowed.length ? allowed[allowed.length - 1] : 100;
      state.setAnte(ante);
    }
    const playEl = root.querySelector('.play');
    if (playEl) playEl.classList.toggle('challenge-on', challengeMode);
    const chCard = root.querySelector('#wvChallengeBtn');
    if (chCard) { chCard.classList.toggle('active', challengeMode); chCard.setAttribute('aria-pressed', challengeMode ? 'true' : 'false'); }
    const chState = root.querySelector('#wvcState');
    if (chState) chState.textContent = challengeMode ? '✓ 오늘의 챌린지 도전 중 — 다시 누르면 해제' : '눌러서 오늘의 챌린지 도전 켜기';
    root.querySelectorAll('[data-tier]').forEach((b) => {
      const id = b.getAttribute('data-tier');
      const t = TIERS.find((x) => x.id === id);
      const afford = !t || t.ante === 0 || state.chips >= t.ante;
      b.classList.toggle('active', id === tier && afford);
      b.disabled = !afford || challengeMode;
    });
    const tierNote = root.querySelector('#anteTierNote');
    if (tierNote) tierNote.textContent = tier !== 'normal' ? 'VIP 티어 선택 중 — 판돈은 티어 입장료로 고정됩니다' : (state.chips < 50000 ? `보유 칩 부족 — VIP 50,000 · HIGH ROLLER 200,000 잠김 (보유 ${fmt(state.chips)} CHIPS)` : '');
    root.querySelectorAll('[data-ante]').forEach((b) => {
      const a = Number(b.getAttribute('data-ante'));
      const capped = a > anteCapNow;
      b.classList.toggle('active', tier === 'normal' && a === ante && !capped);
      b.classList.toggle('ante-locked', capped);
      b.disabled = tier !== 'normal' || state.chips < a || capped;
      // v3.5.6: locked buttons swap to a lock icon + required-difficulty badge (and back when unlocked)
      if (b.dataset.capped !== String(capped)) {
        b.dataset.capped = String(capped);
        b.innerHTML = `<b class="tabular">${capped ? icon('lock', 11) : ''}${fmt(a)}</b><small>${capped ? esc(DIFF_KR[neededDiffForAnte(a)]) + ' 필요' : (a === 100 ? '가볍게' : a === 250 ? '기본' : a === 500 ? '고액' : '올인급')}</small>`;
      }
      b.title = capped ? `${esc(DIFF_KR[diff])} 난이도 베팅 상한 — ${esc(DIFF_KR[neededDiffForAnte(a)])} 이상 필요` : '';
    });
    const anteSeg = root.querySelector('#anteSeg');
    if (anteSeg) anteSeg.classList.toggle('tier-locked', tier !== 'normal');
    const capNote = root.querySelector('#wvAnteCapNote');
    if (capNote) {
      const locks = ANTES.filter((a) => a > anteCapNow);
      capNote.innerHTML = locks.length
        ? `${icon('lock', 11)} <b>${esc(DIFF_KR[diff])} 난이도 베팅 상한</b> — 최대 <b class="tabular">${ANTE_CAP_KR[diff]}</b> · 잠긴 판돈: ${locks.map((a) => fmt(a)).join(' · ')} (더 높은 난이도에서 열립니다)`
        : `${icon('shield', 11)} <b>${esc(DIFF_KR[diff])} 난이도 베팅 상한</b> — 최대 <b class="tabular">${ANTE_CAP_KR[diff]}${tier === 'normal' ? ' (일반 테이블 1,000까지)' : ''}</b> · 모든 판돈 사용 가능`;
      capNote.className = locks.length ? 'wv-line-note ante-cap warn' : 'wv-line-note ante-cap';
    }
    const hcLocked = hcLockedByTier();
    root.querySelectorAll('[data-diff]').forEach((b) => {
      const d = b.getAttribute('data-diff');
      const hcLock = d === 'hardcore' && !state.hardcoreUnlocked();
      const tierLock = !!forced && d !== forced; // not the tier's fixed difficulty → locked
      const locked = hcLock || tierLock;
      b.classList.toggle('active', d === diff && !(hcLock && !forced));
      b.disabled = locked || challengeMode;
      b.classList.toggle('locked', locked);
      b.classList.toggle('tier-forced-lock', tierLock);
      if (d === 'hardcore') {
        const lockSpan = b.querySelector('.wv-hc-lock');
        if (lockSpan) lockSpan.innerHTML = `${hcLock ? icon('lock', 10) + ' 3단계 올클리어 해금' : icon('check', 10) + ' 해금됨'} ${hardcoreProgressHTML()}`;
      }
    });
    const diffNote = root.querySelector('#wvDiffNote');
    if (diffNote) {
      if (tier === 'vip') {
        diffNote.hidden = false;
        diffNote.className = 'wv-diff-note forced';
        diffNote.innerHTML = `${icon('lock', 11)} <b>VIP 50K</b> — 테이블 난이도 <b>어려움 (HARD ×1.5)</b> 고정 · 다른 난이도는 선택할 수 없습니다.`;
      } else if (tier === 'high') {
        diffNote.hidden = false;
        diffNote.className = `wv-diff-note forced ${hcLocked ? 'blocked' : ''}`;
        diffNote.innerHTML = hcLocked
          ? `${icon('lock', 11)} <b>HIGH ROLLER 200K</b> — <b>하드코어 (HARDCORE ×2.5)</b> 전용 테이블 · 해금 필요: 쉬움 · 보통 · 어려움 3단계 올클리어 ${hardcoreProgressHTML()}`
          : `${icon('lock', 11)} <b>HIGH ROLLER 200K</b> — 테이블 난이도 <b>하드코어 (HARDCORE ×2.5)</b> 고정 · 다른 난이도는 선택할 수 없습니다.`;
      } else {
        diffNote.hidden = true;
        diffNote.innerHTML = '';
      }
    }
    root.querySelectorAll('[data-pace]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-pace') === pace));
    root.querySelectorAll('[data-endless]').forEach((b) => { b.classList.toggle('active', (b.getAttribute('data-endless') === '1') === endless); b.disabled = challengeMode; });
    const dInfo = DIFFS.find((x) => x.id === diff) || DIFFS[1];
    const eff = tierAnte();
    const line = root.querySelector('.wv-line');
    const tInfo = TIERS.find((x) => x.id === tier) || TIERS[0];
    const tierTag = tier === 'normal' ? '' : `${esc(tInfo.en)} · `;
    if (line) {
      line.innerHTML = challengeMode
        ? `${icon('sparkles', 12)} <b>일일 챌린지</b> · <b>${esc(dch.name)}</b> — ${esc(dch.rule)} / ${esc(dch.counter)} · 일반 테이블 · 판돈 <b class="tabular">${fmt(eff)}</b> CHIPS · 첫 클리어 <b+>+${fmt(dch.reward)} CHIPS</b> + 칭호 ‘${esc(dch.titleName)}’ (하루 1회)`
        : endless
        ? `${tierTag}무한 모드 <b>ENDLESS</b> · 클리어할 때마다 상금 <b>×1.5</b> · 기본 배수 <b>×${dInfo.mult}</b> (${esc(dInfo.kr)}) · 입장료 <b class="tabular">${fmt(eff)}</b> CHIPS · 쓰러지면 전액 몰수!`
        : `${tierTag}시작 상금 <b class="tabular">${fmt(Math.round(eff * 2 * dInfo.mult))}</b> CHIPS (입장료 ${fmt(eff)} × 승자 독식 ×2.0 × ${esc(dInfo.kr)} ×${dInfo.mult}) · R3 클리어 후 <b>DOUBLE OR NOTHING</b>으로 ×2 무제한 도전!`;
    }
    const poor = root.querySelector('#wvPoor');
    const short = state.chips < eff;
    if (poor) {
      poor.hidden = !short;
      if (short) poor.innerHTML = `${icon('lock', 12)} 보유 칩 부족 — ${tier === 'normal' ? '판돈' : esc(tInfo.en)} 입장료 <b class="tabular">${fmt(eff)}</b> CHIPS가 필요합니다 (보유 ${fmt(state.chips)} CHIPS). 티어를 낮추거나 로비에서 보상을 받아가세요.`;
    }
    const startBtn = root.querySelector('[data-act="start"]');
    if (startBtn) startBtn.disabled = short || hcLocked;
  }

  scope.on(root, 'click', (e) => {
    audio.unlock();
    // v3.2 #36281: toggle today's daily challenge mode
    if (e.target.closest('[data-act="challenge-toggle"]')) {
      audio.click();
      challengeMode = !challengeMode;
      if (challengeMode) { tier = 'normal'; diff = 'normal'; endless = false; }
      refreshSetup();
      return;
    }
    const tierBtn = e.target.closest('[data-tier]');
    if (tierBtn) {
      if (challengeMode) { ctx.toast('일일 챌린지는 일반 테이블 고정입니다 — 챌린지를 해제하고 바꾸세요.', 'warn', 2200); return; }
      const id = tierBtn.getAttribute('data-tier');
      if (tierBtn.disabled) {
        audio.error();
        const t = TIERS.find((x) => x.id === id);
        ctx.toast(`${t ? t.en : 'VIP'} 입장료 ${fmt(t ? t.ante : 0)} CHIPS가 필요합니다 — 보유 ${fmt(state.chips)} CHIPS`, 'warn', 2600);
        return;
      }
      audio.click();
      tier = ['normal', 'vip', 'high'].includes(id) ? id : 'normal';
      state.setTableTier(tier);
      // v2.9.1 #35182/#35193: tier switch pins the tier's difficulty (GENERAL frees all · VIP hard · HIGH ROLLER hardcore)
      const fd = forcedDiffOf(tier);
      if (fd) {
        diff = fd;
        if (fd !== 'hardcore' || state.hardcoreUnlocked()) state.setDifficulty(diff);
      } else if (diff === 'hardcore' && !state.hardcoreUnlocked()) diff = 'normal';
      refreshSetup();
      return;
    }
    const anteBtn = e.target.closest('[data-ante]');
    if (anteBtn && !anteBtn.disabled && tier === 'normal') {
      audio.click();
      ante = Number(anteBtn.getAttribute('data-ante'));
      state.setAnte(ante);
      refreshSetup();
      return;
    }
    const diffBtnEl = e.target.closest('[data-diff]');
    if (diffBtnEl) {
      const picking = diffBtnEl.getAttribute('data-diff');
      if (diffBtnEl.disabled) {
        audio.error();
        if (tier === 'high' && !state.hardcoreUnlocked()) { ctx.toast('HIGH ROLLER 200K는 하드코어 전용 — 쉬움 · 보통 · 어려움을 모두 클리어해야 해금됩니다!', 'warn', 2600); return; }
        if (forcedDiffOf(tier)) { const fd = DIFFS.find((x) => x.id === forcedDiffOf(tier)); ctx.toast(`${tier === 'vip' ? 'VIP 50K' : 'HIGH ROLLER 200K'}는 ${fd ? fd.kr : forcedDiffOf(tier)} 난이도 고정입니다.`, 'warn', 2200); return; }
        if (picking === 'hardcore' && !state.hardcoreUnlocked()) { audio.error(); ctx.toast('하드코어는 쉬움 · 보통 · 어려움을 모두 클리어해야 해금됩니다!', 'warn', 2400); return; }
        return;
      }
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
      if (challengeMode) { ctx.toast('일일 챌린지는 3라운드 고정입니다 — 챌린지를 해제하고 바꾸세요.', 'warn', 2200); return; }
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
      const eff = tierAnte();
      if (hcLockedByTier()) {
        audio.error();
        ctx.toast('HIGH ROLLER 200K는 하드코어 전용 — 쉬움 · 보통 · 어려움을 모두 클리어해 해금하세요!', 'warn', 2800);
        return;
      }
      if (state.chips < eff) {
        audio.error();
        ctx.toast('칩이 부족해요 — 티어를 낮추거나 로비에서 일일 보너스를 받아가세요.', 'warn');
        return;
      }
      starting = true;
      audio.cashout();
      audio.shellRack();
      // diegetic waiver signing stamp before the camera glides into the table (v2.4 flow)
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
          if (challengeMode) ctx.go(`#/buckshot?challenge=1&ante=${eff}&tier=normal&diff=normal&speed=${pace}&endless=0&instant=1`);
          else ctx.go(`#/buckshot?ante=${eff}&tier=${tier}&diff=${forcedDiffOf(tier) || diff}&speed=${pace}&endless=${endless ? '1' : '0'}&instant=1`);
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
      return { screen: 'play', ante, tier, effAnte: tierAnte(), diff, forcedDiff: forcedDiffOf(tier), hcLocked: hcLockedByTier(), pace, endless, challengeMode, challenge: dch, chips: state.chips, scene3d: stage.scene ? { ready: stage.scene.ready, loaded: stage.scene.loaded, errors: stage.scene.errors } : null };
    },
  };
}
