// BUCKSHOT ROULETTE v3.5.6 — 4-tier dealer AI core (pure, DOM-free, QA/simulation importable)
//   easy     : 높은 의도적 실수율 + 단순 확률 판단 + 도구 연계 최소
//   normal   : 기본 확률 판단 + 적당한 도구 활용 + 일부 실수
//   hard     : 실수 극소화 + 정보 도구(돋보기/예언폰) 적극 활용 + 쇠톱/수갑 연계
//   hardcore : 실수율 0% + 남은 탄 확률 · 기억한 탄 위치(돋보기/예언폰/반전기) 기반 최적 기댓값/킬각 + 도구 콤보 + 낭비 0
//
// view = {
//   diff: 'easy'|'normal'|'hard'|'hardcore',
//   tierLv: 0|1|2,                      // internal high-stakes table brain (never surfaced in UI)
//   me: { hp, maxHp, items },            // dealer
//   opp: { hp, maxHp, items },           // player
//   remaining: { live, blank },          // shells left in this magazine
//   total: <number>,                     // shells left (== remaining.live + remaining.blank)
//   known: (null|'L'|'B')[],             // dealer private knowledge per position (0 = current chamber)
//   sawed: bool,                         // dealer's own saw armed
//   oppCuffed: bool, oppCuffCd: bool,    // player is SKIP-pending / just-skipped (cannot be re-cuffed yet)
//   meHealBlocked: bool, oppHealBlocked: bool, // R3 wire-cut healing lock
// }
// returns { action: 'item'|'shoot', key, stealKey, target: 'player'|'dealer', madeMistake }

export const AI_MISTAKE_P = { easy: 0.40, normal: 0.20, hard: 0.04, hardcore: 0 };
export const AI_DIFFS = ['easy', 'normal', 'hard', 'hardcore'];

function has(it, k) { return (Number(it && it[k]) || 0) > 0; }

// Belief state: dealer knowledge per chamber position + count inference (any certain shell fills the rest).
export function knowledgeView(view) {
  const n = Math.max(0, Number(view.total) || 0);
  const know = new Array(n).fill(null);
  const src = view.known || [];
  for (let i = 0; i < n; i++) { const t = src[i]; if (t === 'L' || t === 'B') know[i] = t; }
  const remL = Math.max(0, Number(view.remaining && view.remaining.live) || 0);
  const remB = Math.max(0, Number(view.remaining && view.remaining.blank) || 0);
  let kL = 0, kB = 0, kU = 0;
  for (let i = 0; i < n; i++) { if (know[i] === 'L') kL++; else if (know[i] === 'B') kB++; else kU++; }
  let uL = Math.max(0, remL - kL), uB = Math.max(0, remB - kB);
  if (kU > 0) {
    if (uL === 0) { for (let i = 0; i < n; i++) if (know[i] === null) know[i] = 'B'; }
    else if (uB === 0) { for (let i = 0; i < n; i++) if (know[i] === null) know[i] = 'L'; }
  }
  const pAt = (i) => {
    if (i < 0 || i >= n) return 0;
    if (know[i] === 'L') return 1;
    if (know[i] === 'B') return 0;
    let l = 0, b = 0, u = 0;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      if (know[j] === 'L') l++; else if (know[j] === 'B') b++; else u++;
    }
    void u;
    const leftL = Math.max(0, remL - l), leftB = Math.max(0, remB - b);
    const den = leftL + leftB;
    return den > 0 ? leftL / den : 0;
  };
  const unknownFrom = (from) => {
    let c = 0;
    for (let i = from; i < n; i++) if (know[i] === null) c++;
    return c;
  };
  return { n, know, pAt, p0: n ? pAt(0) : 0, unknownFrom };
}

// Dealer steal-chip target selection: the stolen item is applied IMMEDIATELY to the thief.
function stealPick(view, K, level) {
  const op = view.opp || {};
  const oi = op.items || {};
  const keys = ['charge', 'cuffs', 'saw', 'invert', 'magnifier', 'phone', 'drink', 'pill'].filter((k) => has(oi, k));
  if (!keys.length) return null;
  const cuffsBlocked = !!view.oppCuffed || !!view.oppCuffCd;
  const canSteal = (k) => {
    if (!keys.includes(k)) return false;
    if (k === 'cuffs' && cuffsBlocked) return false; // already SKIP-pending → effect void
    if (k === 'saw' && K.know[0] !== 'L') return false; // only steal a saw when the current shell is certainly LIVE (never on unknown/BLANK)
    if (k === 'charge' && (view.meHealBlocked || view.me.hp >= view.me.maxHp)) return false; // wasted heal
    if (k === 'pill' && (view.meHealBlocked || view.me.hp < 2 || view.me.hp > view.me.maxHp - 2)) return false;
    if (k === 'phone' && !(K.n >= 2 && K.know[0] === null)) return false;
    if (k === 'magnifier' && K.know[0] !== null) return false;
    if (k === 'invert' && K.know[0] === 'L') return false;
    if (k === 'drink' && K.know[0] === 'L') return false;
    return true;
  };
  const p0 = K.p0;
  const oppHp = op.hp;
  const dmg = view.sawed ? 2 : 1;
  let pref;
  if (level === 'easy') pref = ['drink', 'magnifier', 'phone', 'charge', 'saw', 'cuffs', 'invert', 'pill'];
  else if (level === 'normal') pref = ['charge', 'cuffs', 'saw', 'invert', 'magnifier', 'phone', 'drink', 'pill'];
  else if (level === 'hard') pref = ['charge', 'cuffs', 'saw', 'invert', 'magnifier', 'phone', 'drink', 'pill'];
  else {
    // hardcore: value order — free skip first unless a lethal shot is already lined up; heal if hurt; then damage tools; then info
    pref = [];
    if (!(K.know[0] === 'L' && oppHp <= dmg)) pref.push('cuffs');
    if (view.me.hp < view.me.maxHp) pref.push('charge');
    if (K.know[0] === 'L' || p0 >= 0.5) pref.push('saw');
    if (K.know[0] === 'B' || p0 < 0.45) pref.push('invert');
    if (K.know[0] === null) pref.push('magnifier', 'phone');
    pref.push('saw', 'cuffs', 'invert', 'charge', 'magnifier', 'phone', 'drink', 'pill');
  }
  for (const k of pref) if (canSteal(k)) return k;
  return null;
}

export function aiDecide(view, rnd = Math.random) {
  const diff = AI_DIFFS.includes(view && view.diff) ? view.diff : 'normal';
  const tierLv = Math.max(0, Math.min(2, Number(view && view.tierLv) || 0));
  const K = knowledgeView(view);
  const n = K.n;
  const me = view.me || { hp: 1, maxHp: 1, items: {} };
  const op = view.opp || { hp: 1, maxHp: 1, items: {} };
  const it = me.items || {};
  const myHp = Number(me.hp) || 0, oppHp = Number(op.hp) || 0, maxHp = Number(me.maxHp) || 1;
  if (n <= 0) return { diff, madeMistake: false, action: 'shoot', key: null, stealKey: null, target: 'player', front: null, p0: 0 };

  const baseMp = AI_MISTAKE_P[diff] === undefined ? 0.2 : AI_MISTAKE_P[diff];
  const mp = tierLv >= 2 ? 0 : tierLv === 1 ? baseMp * 0.4 : baseMp;
  const madeMistake = mp > 0 && rnd() < mp;
  const p0 = K.p0;
  const known0 = K.know[0];
  const dmg = view.sawed ? 2 : 1;
  const cuffsOk = has(it, 'cuffs') && !view.oppCuffed && !view.oppCuffCd;
  const canHeal = has(it, 'charge') && !view.meHealBlocked && myHp < maxHp;
  const stealableNow = has(it, 'steal') && ['charge', 'cuffs', 'saw', 'invert', 'magnifier', 'phone', 'drink', 'pill']
    .some((k) => has(op.items, k) && !(k === 'cuffs' && (view.oppCuffed || view.oppCuffCd)));
  const out = { diff, madeMistake, action: 'shoot', key: null, stealKey: null, target: null, front: known0 || null, p0 };

  // ---- intentional mistake: skips the item phase and ignores what it knows ----
  if (madeMistake) {
    out.target = rnd() < 0.5 ? 'player' : 'dealer';
    return out;
  }

  const item = (key, extra) => Object.assign(out, { action: 'item', key, target: null }, extra || {});
  const shoot = (target) => Object.assign(out, { action: 'shoot', target });

  // =========================================================== EASY
  if (diff === 'easy') {
    if (canHeal && rnd() < 0.55) return item('charge');
    if (has(it, 'pill') && !view.meHealBlocked && myHp >= 2 && myHp < maxHp && rnd() < 0.30) return item('pill');
    if (has(it, 'magnifier') && known0 === null && rnd() < 0.45) return item('magnifier');
    if (stealableNow && rnd() < 0.25) { const sk = stealPick(view, K, 'easy'); if (sk) return item('steal', { stealKey: sk }); }
    if (has(it, 'phone') && n >= 2 && known0 === null && rnd() < 0.35) return item('phone');
    if (has(it, 'saw') && !view.sawed && known0 === 'L' && oppHp >= 2 && rnd() < 0.45) return item('saw');
    if (cuffsOk && rnd() < 0.35) return item('cuffs');
    if (has(it, 'invert') && known0 === 'B' && oppHp <= 1 && rnd() < 0.25) return item('invert');
    if (has(it, 'drink') && known0 === 'B' && n > 1 && rnd() < 0.50) return item('drink');
    if (known0 === 'L') return shoot('player');
    if (known0 === 'B') return shoot('dealer');
    if (p0 >= 0.5) return shoot(rnd() < 0.85 ? 'player' : 'dealer');
    if (p0 >= 0.34) return shoot(rnd() < 0.5 ? 'player' : 'dealer');
    if (oppHp === 1 && p0 >= 0.34) return shoot('player');
    return shoot('dealer');
  }

  // =========================================================== NORMAL
  if (diff === 'normal') {
    if (canHeal && rnd() < 0.85) return item('charge');
    if (has(it, 'pill') && !view.meHealBlocked && myHp >= 2 && myHp < maxHp && rnd() < 0.50) return item('pill');
    if (has(it, 'magnifier') && known0 === null && rnd() < 0.80) return item('magnifier');
    if (has(it, 'phone') && n >= 2 && known0 === null && rnd() < 0.75) return item('phone');
    if (stealableNow && rnd() < 0.60) { const sk = stealPick(view, K, 'normal'); if (sk) return item('steal', { stealKey: sk }); }
    if (known0 === 'L') {
      if (has(it, 'saw') && !view.sawed && oppHp >= 2 && rnd() < 0.80) return item('saw');
      if (cuffsOk && rnd() < 0.65) return item('cuffs');
      return shoot('player');
    }
    if (known0 === 'B') {
      if (has(it, 'invert') && ((oppHp <= 1) || ((has(it, 'saw') || view.sawed) && oppHp <= 2)) && rnd() < 0.6) return item('invert');
      if (has(it, 'drink') && n > 1 && rnd() < 0.50) return item('drink');
      return shoot('dealer');
    }
    if (cuffsOk && p0 >= 0.55 && oppHp > dmg && rnd() < 0.60) return item('cuffs');
    if (has(it, 'saw') && !view.sawed && p0 >= 0.70 && oppHp >= 2 && rnd() < 0.60) return item('saw');
    if (p0 >= 0.5) return shoot('player');
    if (Math.abs(p0 - 0.5) < 0.09 && rnd() < 0.4) return shoot(rnd() < 0.5 ? 'player' : 'dealer');
    if (oppHp === 1 && p0 >= 0.34) return shoot('player');
    return shoot('dealer');
  }

  // =========================================================== HARD
  if (diff === 'hard') {
    if (canHeal) return item('charge');
    if (has(it, 'pill') && !view.meHealBlocked && myHp >= 2 && myHp <= maxHp - 2) return item('pill');
    if (stealableNow) { const sk = stealPick(view, K, 'hard'); if (sk) return item('steal', { stealKey: sk }); }
    if (has(it, 'magnifier') && known0 === null) return item('magnifier');
    if (has(it, 'phone') && n >= 2 && known0 === null) return item('phone');
    if (known0 === 'L') {
      if (has(it, 'saw') && !view.sawed && oppHp >= 2) return item('saw');
      if (cuffsOk && oppHp > dmg) return item('cuffs');
      return shoot('player');
    }
    if (known0 === 'B') {
      const killLine = oppHp <= 1 || ((has(it, 'saw') || view.sawed) && oppHp <= 2);
      if (has(it, 'invert') && killLine) return item('invert');
      if (has(it, 'drink') && n > 1 && rnd() < 0.35) return item('drink');
      return shoot('dealer');
    }
    // unknown chamber
    if (has(it, 'invert') && p0 <= 0.35 && oppHp <= 2) return item('invert');
    if (cuffsOk && p0 >= 0.5 && oppHp > dmg) return item('cuffs');
    if (has(it, 'saw') && !view.sawed && p0 >= 0.70 && oppHp >= 2) return item('saw');
    if (oppHp <= dmg && p0 >= 0.40) return shoot('player');
    if (myHp <= dmg && p0 >= 0.45) return shoot('player');
    if (p0 >= 0.5) return shoot('player');
    return shoot('dealer');
  }

  // =========================================================== HARDCORE (0% mistake · optimal EV)
  if (canHeal) return item('charge');
  if (has(it, 'pill') && !view.meHealBlocked && myHp >= 2 && myHp <= maxHp - 2) return item('pill');
  if (stealableNow) { const sk = stealPick(view, K, 'hardcore'); if (sk) return item('steal', { stealKey: sk }); }
  if (has(it, 'magnifier') && known0 === null) return item('magnifier');
  if (has(it, 'phone') && n >= 2 && known0 === null && K.unknownFrom(1) > 0) return item('phone');
  if (known0 === 'L') {
    if (has(it, 'saw') && !view.sawed && oppHp >= 2) return item('saw');
    if (cuffsOk && oppHp > dmg) return item('cuffs');
    return shoot('player');
  }
  if (known0 === 'B') {
    const sawReady = has(it, 'saw') || view.sawed;
    const killLine = oppHp <= 1 || (sawReady && oppHp <= 2);
    if (has(it, 'invert') && killLine) return item('invert');
    return shoot('dealer'); // self-BLANK extra turn — never wastes a can or a saw on a known blank
  }
  // unknown chamber — EV / kill-line thresholds
  if (has(it, 'invert') && p0 <= 0.40) {
    const sawReady = has(it, 'saw') || view.sawed;
    const killAfterFlip = oppHp <= 1 || (sawReady && oppHp <= 2);
    if (killAfterFlip || p0 <= 0.33) return item('invert');
  }
  if (cuffsOk && oppHp > dmg) return item('cuffs'); // free skip — only wasted if this very shot kills
  if (has(it, 'saw') && !view.sawed && oppHp >= 2 && p0 >= 0.50) return item('saw');
  if (oppHp <= dmg && p0 >= 0.20) return shoot('player');
  if (myHp <= dmg && p0 >= 0.34) return shoot('player');
  if (p0 >= 0.5) return shoot('player');
  return shoot('dealer');
}

// QA helper: measure the intentional-mistake rate of a difficulty.
export function aiMistakeRate(diff, n = 4000, rnd = Math.random) {
  let m = 0;
  const N = Math.max(1, Number(n) || 4000);
  const view = {
    diff, tierLv: 0,
    me: { hp: 4, maxHp: 6, items: {} }, opp: { hp: 4, maxHp: 6, items: {} },
    remaining: { live: 2, blank: 2 }, total: 4, known: [null, null, null, null],
    sawed: false, oppCuffed: false, oppCuffCd: false, meHealBlocked: false, oppHealBlocked: false,
  };
  for (let i = 0; i < N; i++) { const p = aiDecide(view, rnd); if (p.madeMistake) m++; }
  return { diff, n: N, mistakes: m, rate: m / N };
}
