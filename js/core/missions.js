// BLUFF CLUB v2.9 — 오늘의 미션 3종 (#34796)
// 00:00 KST 자동 갱신 · 쉬움 / 보통 / 하드코어·도전 각 1개 · [보상 받기] 30,000 ~ 150,000 CHIPS
// 3개 모두 완료 보너스 +50,000 CHIPS · 전용 키 `dailyMissions` (ADMIN · 유저 관리 · Firebase 경로와 분리)
import { icon } from './icons.js?v=3.5.1';
import { esc, fmt, kstDay } from './util.js?v=3.5.1';
import { openModal, closeModal } from './ui.js?v=3.5.1';
import { audio } from './audio.js?v=3.5.1';

export const MISSION_TIERS = {
  easy: { kr: '쉬움', en: 'EASY', reward: 30000 },
  normal: { kr: '보통', en: 'NORMAL', reward: 70000 },
  hard: { kr: '하드코어 · 도전', en: 'CHALLENGE', reward: 150000 },
};
export const MISSION_BONUS = 50000;
export const MISSION_ORDER = ['easy', 'normal', 'hard'];

const winIs = (ev, fn) => ev.type === 'win' && (!fn || fn(ev));

export const MISSION_DEFS = [
  // ---------- EASY (30,000) ----------
  { id: 'e_win1', tier: 'easy', text: '아무 대전 1판 승리', goal: 1, match: (ev) => (winIs(ev) ? 1 : 0) },
  { id: 'e_selfblank2', tier: 'easy', text: '공탄으로 자신을 쏴 추가 턴 2회', goal: 2, match: (ev) => (ev.type === 'self_blank' ? 1 : 0) },
  { id: 'e_steal2', tier: 'easy', text: '스틸칩으로 도구 훔치기 2회', goal: 2, match: (ev) => (ev.type === 'steal_use' ? 1 : 0) },
  { id: 'e_saw1', tier: 'easy', text: '쇠톱(×2) 강화 격발로 킬 1회', goal: 1, match: (ev) => (ev.type === 'saw_kill' ? 1 : 0) },
  { id: 'e_pill1', tier: 'easy', text: '유효기간 지난 약으로 HP 회복 1회', goal: 1, match: (ev) => (ev.type === 'pill_heal' ? 1 : 0) },
  { id: 'e_clear2', tier: 'easy', text: '솔로 라운드 클리어 2회', goal: 2, match: (ev) => (ev.type === 'round_clear' && ev.mode === 'solo' ? 1 : 0) },
  // ---------- NORMAL (70,000) ----------
  { id: 'n_streak3', tier: 'normal', text: '3연승 달성', goal: 3, max: true, match: (ev) => (winIs(ev) ? Math.max(0, Number(ev.streak) || 0) : 0) },
  { id: 'n_saw2', tier: 'normal', text: '쇠톱으로 강화 격발 킬 2회', goal: 2, match: (ev) => (ev.type === 'saw_kill' ? 1 : 0) },
  { id: 'n_mpwin1', tier: 'normal', text: '멀티 1판 우승', goal: 1, match: (ev) => (winIs(ev, (e) => e.mode === 'multi') ? 1 : 0) },
  { id: 'n_hardclear', tier: 'normal', text: '어려움 이상 난이도 클리어', goal: 1, match: (ev) => (winIs(ev, (e) => e.mode === 'solo' && (e.diff === 'hard' || e.diff === 'hardcore')) ? 1 : 0) },
  { id: 'n_double', tier: 'normal', text: 'DOUBLE OR NOTHING ×2 도전 성공', goal: 1, match: (ev) => (winIs(ev, (e) => (Number(e.sets) || 0) >= 2) ? 1 : 0) },
  { id: 'n_steal3', tier: 'normal', text: '스틸칩 3회 사용', goal: 3, match: (ev) => (ev.type === 'steal_use' ? 1 : 0) },
  // ---------- HARD / CHALLENGE (150,000) ----------
  { id: 'h_hardcore', tier: 'hard', text: '하드코어 난이도 1회 클리어', goal: 1, match: (ev) => (winIs(ev, (e) => e.mode === 'solo' && e.diff === 'hardcore') ? 1 : 0) },
  { id: 'h_vip', tier: 'hard', text: 'VIP 50K 이상 테이블 승리', goal: 1, match: (ev) => (winIs(ev, (e) => (Number(e.ante) || 0) >= 50000) ? 1 : 0) },
  { id: 'h_mpwin2', tier: 'hard', text: '멀티 2판 우승', goal: 2, match: (ev) => (winIs(ev, (e) => e.mode === 'multi') ? 1 : 0) },
  { id: 'h_saw3', tier: 'hard', text: '쇠톱으로 강화 격발 킬 3회', goal: 3, match: (ev) => (ev.type === 'saw_kill' ? 1 : 0) },
  { id: 'h_bank100k', tier: 'hard', text: '한 판에서 100,000 칩 이상 획득', goal: 1, match: (ev) => (winIs(ev, (e) => (Number(e.payout) || 0) >= 100000) ? 1 : 0) },
  { id: 'h_steal5', tier: 'hard', text: '스틸칩 5회 사용', goal: 5, match: (ev) => (ev.type === 'steal_use' ? 1 : 0) },
];

const DEF_BY_ID = Object.fromEntries(MISSION_DEFS.map((d) => [d.id, d]));

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Deterministic daily pick: every device gets the exact same 3 missions for a given KST day.
export function dailyMissionIds(day) {
  const out = [];
  for (const tier of MISSION_ORDER) {
    const pool = MISSION_DEFS.filter((d) => d.tier === tier);
    const seed = hashStr(`${day}:${tier}`);
    // vary the offset so consecutive days never repeat the same mission back-to-back
    const dayNum = Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000) || 0;
    const idx = (seed + dayNum + Math.floor(dayNum / pool.length)) % pool.length;
    out.push(pool[idx].id);
  }
  return out;
}

export function dailyDefs(day = kstDay()) {
  return dailyMissionIds(day).map((id) => DEF_BY_ID[id]).filter(Boolean);
}

function freshDaily(day) {
  return { day, progress: {}, claimed: {}, bonusClaimed: false };
}

// Normalizes profile.dailyMissions to today's KST day (auto-reset at 00:00 KST). Never touches other keys.
export function ensureDaily(state) {
  const day = kstDay();
  let dm = state.profile.dailyMissions;
  if (!dm || typeof dm !== 'object' || dm.day !== day) {
    dm = freshDaily(day);
    state.profile.dailyMissions = dm;
  }
  if (!dm.progress || typeof dm.progress !== 'object') dm.progress = {};
  if (!dm.claimed || typeof dm.claimed !== 'object') dm.claimed = {};
  dm.bonusClaimed = !!dm.bonusClaimed;
  return dm;
}

export function missionSummary(state) {
  const dm = ensureDaily(state);
  const defs = dailyDefs(dm.day);
  const missions = defs.map((d) => {
    const goal = d.goal;
    const progress = Math.min(goal, Math.max(0, Number(dm.progress[d.id]) || 0));
    const done = progress >= goal;
    const claimed = !!dm.claimed[d.id];
    return { id: d.id, tier: d.tier, text: d.text, goal, progress, done, claimed, reward: MISSION_TIERS[d.tier].reward, claimable: done && !claimed };
  });
  const claimedCount = missions.filter((m) => m.claimed).length;
  const allClaimed = claimedCount === missions.length && missions.length === 3;
  const claimable = missions.filter((m) => m.claimable).length;
  const bonusClaimable = allClaimed && !dm.bonusClaimed;
  return {
    day: dm.day,
    missions,
    doneCount: missions.filter((m) => m.done).length,
    claimedCount,
    claimable,
    bonusClaimable,
    bonusClaimed: !!dm.bonusClaimed,
    bonus: MISSION_BONUS,
    allClaimed,
  };
}

// Called from solo / multi game code whenever something mission-relevant happens.
// type: win | saw_kill | steal_use | self_blank | pill_heal | round_clear
export function recordMissionEvent(state, type, payload = {}) {
  if (!state) return [];
  const dm = ensureDaily(state);
  const defs = dailyDefs(dm.day);
  const ev = Object.assign({ type }, payload || {});
  const changed = [];
  for (const d of defs) {
    if (dm.claimed[d.id]) continue;
    let val = 0;
    try { val = Number(d.match(ev)) || 0; } catch (_) { val = 0; }
    if (!val) continue;
    const prev = Math.max(0, Number(dm.progress[d.id]) || 0);
    const next = d.max ? Math.min(d.goal, Math.max(prev, val)) : Math.min(d.goal, prev + val);
    if (next !== prev) {
      dm.progress[d.id] = next;
      changed.push({ id: d.id, prev, next, done: next >= d.goal });
    }
  }
  if (changed.length) {
    state.save();
    state.emit();
  }
  return changed;
}

export function claimMission(state, id) {
  const dm = ensureDaily(state);
  const def = DEF_BY_ID[id];
  if (!def) return 0;
  if (!dailyDefs(dm.day).some((d) => d.id === id)) return 0;
  const goal = def.goal;
  if ((Number(dm.progress[id]) || 0) < goal || dm.claimed[id]) return 0;
  const reward = MISSION_TIERS[def.tier].reward;
  dm.claimed[id] = true;
  state.grant(reward, 'mission', `오늘의 미션 보상 · ${def.text} +${fmt(reward)}`);
  return reward;
}

export function claimMissionBonus(state) {
  const dm = ensureDaily(state);
  const defs = dailyDefs(dm.day);
  if (dm.bonusClaimed) return 0;
  if (!defs.every((d) => !!dm.claimed[d.id])) return 0;
  dm.bonusClaimed = true;
  state.grant(MISSION_BONUS, 'mission', `오늘의 미션 3/3 완료 보너스 +${fmt(MISSION_BONUS)}`);
  return MISSION_BONUS;
}

function tierBadge(tier) {
  const t = MISSION_TIERS[tier] || MISSION_TIERS.easy;
  return `<span class="ms-tier ${esc(tier)}"><b class="en">${esc(t.en)}</b><small>${esc(t.kr)}</small></span>`;
}

function modalBodyHTML(state) {
  const s = missionSummary(state);
  const rows = s.missions
    .map((m) => {
      const pct = Math.round((m.progress / m.goal) * 100);
      const btn = m.claimed
        ? `<span class="ms-done-tag en">${icon('check', 12)} 받음</span>`
        : m.claimable
          ? `<button type="button" class="btn btn-gold btn-sm ms-claim" data-claim="${esc(m.id)}">${icon('coin', 13)} 보상 받기 <b class="tabular">+${fmt(m.reward)}</b></button>`
          : `<button type="button" class="btn btn-ghost btn-sm ms-claim" disabled>${icon('lock', 12)} ${fmt(m.reward)}</button>`;
      return `<li class="ms-row ${m.claimed ? 'claimed' : m.done ? 'done' : ''} ${m.tier}">
        ${tierBadge(m.tier)}
        <div class="ms-mid">
          <b class="ms-text">${esc(m.text)}</b>
          <div class="ms-bar"><i style="width:${pct}%"></i></div>
          <small class="ms-prog tabular">${m.progress} / ${m.goal}${m.done ? ' · 완료!' : ''}</small>
        </div>
        <div class="ms-act">${btn}</div>
      </li>`;
    })
    .join('');
  const bonusBtn = s.bonusClaimed
    ? `<span class="ms-done-tag en">${icon('check', 12)} 받음</span>`
    : s.bonusClaimable
      ? `<button type="button" class="btn btn-gold btn-sm ms-bonus-claim" data-claim-bonus="1">${icon('gift', 13)} 보너스 받기 <b class="tabular">+${fmt(MISSION_BONUS)}</b></button>`
      : `<button type="button" class="btn btn-ghost btn-sm ms-bonus-claim" data-claim-bonus="1" disabled>${icon('lock', 12)} +${fmt(MISSION_BONUS)}</button>`;
  return `<div class="ms-card">
    <div class="ms-head">
      <div><b class="en">DAILY MISSIONS</b><span>${esc(s.day)} (KST) · 매일 00:00 자동 갱신</span></div>
      <span class="ms-count tabular">${icon('target', 13)} ${s.claimedCount}/3 수령</span>
    </div>
    <ol class="ms-list">${rows}</ol>
    <div class="ms-bonus ${s.allClaimed ? 'ready' : ''}">
      <span class="ms-bonus-ic">${icon('gift', 18)}</span>
      <div class="ms-bonus-txt"><b>3개 모두 완료 보너스</b><small>오늘의 미션 3종을 모두 수령하면 추가 지급</small></div>
      <div class="ms-act">${bonusBtn}</div>
    </div>
    <p class="ms-foot">보상은 가상 CHIPS로만 지급됩니다 · 100% 가상 칩 전용</p>
  </div>`;
}

// Home / lobby modal — [보상 받기] claims right here (no page change).
export function openMissionsModal(ctx) {
  const { state, toast } = ctx || {};
  if (!state) return;
  const mount = (back) => {
    const host = back.querySelector('.modal-body');
    if (!host) return;
    host.innerHTML = modalBodyHTML(state);
    host.querySelectorAll('[data-claim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-claim');
        const got = claimMission(state, id);
        if (!got) return;
        try { audio.unlock(); audio.missionReward(); } catch (_) {}
        try { if (ctx && ctx.fx) ctx.fx.burst(window.innerWidth / 2, window.innerHeight * 0.42, { count: 16, colors: ['#ffe1a1', '#f2c46d', '#ffffff'], speed: [2, 6] }); } catch (_) {}
        try { if (toast) toast(`미션 보상 +${fmt(got)} CHIPS 수령!`, 'gold', 2200); } catch (_) {}
        mount(back);
      });
    });
    const bBtn = host.querySelector('[data-claim-bonus]');
    if (bBtn) {
      bBtn.addEventListener('click', () => {
        const got = claimMissionBonus(state);
        if (!got) return;
        try { audio.unlock(); audio.missionReward(); } catch (_) {}
        try { if (toast) toast(`3/3 완료 보너스 +${fmt(got)} CHIPS!`, 'gold', 2400); } catch (_) {}
        mount(back);
      });
    }
  };
  openModal({
    title: 'DAILY MISSIONS <span class="modal-kr">오늘의 미션</span>',
    sub: '매일 00:00 KST 자동 갱신 · 쉬움 / 보통 / 하드코어·도전 각 1개',
    html: modalBodyHTML(state),
    panelCls: 'modal-missions',
    onMount: (back) => {
      mount(back);
    },
    actions: [{ label: '닫기', cls: 'btn-gold' }],
  });
}

export { closeModal };
