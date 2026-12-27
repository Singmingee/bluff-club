// BUCKSHOT ROULETTE v3.5.6 — 4-tier dealer AI simulation (node, no browser)
// Runs the SAME standard duel for every difficulty: HP 6 vs 6 · R3 wire-cut rule · 4 items per reload from the
// 9-item pool (DoN-style draw caps) · R3 fixed magazine list · cuffs 3 principles · phone (current chamber excluded)
// · reload → player first. The PLAYER is always the same fixed reference bot; only the DEALER AI difficulty changes.
//   node tests/buckshot_ai_sim_v356.mjs [games=1000] [seed=20261227] [out=json]
import { aiDecide, AI_DIFFS, knowledgeView } from '../js/games/buckshot-ai.js';

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LOADS_R3 = [[1, 2], [4, 4], [3, 2], [4, 2], [5, 3]];
const ITEM_KEYS = ['magnifier', 'drink', 'cuffs', 'saw', 'charge', 'invert', 'phone', 'steal', 'pill'];
const CAPS = { saw: 3, magnifier: 3, drink: 2, charge: 1, cuffs: 1, pill: 1, phone: 1, steal: 2, invert: 8 };
const MAX_SLOTS = 8;
const MAX_HP = 6;

function zero() { return { magnifier: 0, drink: 0, cuffs: 0, saw: 0, charge: 0, invert: 0, phone: 0, steal: 0, pill: 0 }; }
function totalInv(inv) { return ITEM_KEYS.reduce((a, k) => a + (inv[k] || 0), 0); }

function makeGame(rnd) {
  const g = {
    hp: { player: MAX_HP, dealer: MAX_HP },
    maxHp: MAX_HP,
    items: { player: zero(), dealer: zero() },
    drawn: { player: zero(), dealer: zero() },
    seen: { player: null, dealer: null },       // magnifier read on current shell
    pred: { player: null, dealer: null },       // phone prediction { idx, type } (absent from servers: other side must not know)
    cuffs: { player: false, dealer: false },    // pending skip
    cuffCd: { player: false, dealer: false },   // just-skipped → cannot be re-cuffed until a real turn
    sawed: { player: false, dealer: false },
    blackout: { player: false, dealer: false },
    shells: [], remaining: { live: 0, blank: 0 },
    reloadNo: 0,
    turn: 'player',
    rnd,
    turns: 0,
  };
  drawItems(g, 'player', 4);
  drawItems(g, 'dealer', 4);
  return g;
}

function drawLoad(g) {
  const base = LOADS_R3[Math.min(g.reloadNo, LOADS_R3.length - 1)];
  g.reloadNo += 1;
  g.shells = [...Array(base[0]).fill('L'), ...Array(base[1]).fill('B')];
  for (let i = g.shells.length - 1; i > 0; i--) {
    const j = Math.floor(g.rnd() * (i + 1));
    [g.shells[i], g.shells[j]] = [g.shells[j], g.shells[i]];
  }
  g.remaining = { live: base[0], blank: base[1] };
  g.seen = { player: null, dealer: null };
  g.pred = { player: null, dealer: null };
}

function drawItems(g, side, n) {
  for (let i = 0; i < n; i++) {
    if (totalInv(g.items[side]) >= MAX_SLOTS) break; // full → incoming item discarded
    const pool = ITEM_KEYS.filter((k) => (g.drawn[side][k] || 0) < CAPS[k]);
    if (!pool.length) break;
    const k = pool[Math.floor(g.rnd() * pool.length)];
    g.drawn[side][k] += 1;
    g.items[side][k] += 1;
  }
}

function reload(g) {
  g.cuffs = { player: false, dealer: false };
  g.cuffCd = { player: false, dealer: false };
  drawLoad(g);
  drawItems(g, 'player', 4);
  drawItems(g, 'dealer', 4);
  g.turn = 'player'; // solo rule: the player always shoots first after every reload
}

// knowledge array per seat from its private reads (peek at idx0 + phone prediction at idx k)
function knownArr(g, side) {
  const arr = new Array(g.shells.length).fill(null);
  for (let i = 0; i < arr.length; i++) {
    if (g.seen[side] !== null && i === 0) arr[i] = g.seen[side];
    if (g.pred[side] && g.pred[side].idx === i) arr[i] = g.pred[side].type;
  }
  return arr;
}

function buildView(g, side) {
  const opp = side === 'player' ? 'dealer' : 'player';
  return {
    diff: side === 'dealer' ? g.diff : 'hard',
    tierLv: 0,
    me: { hp: g.hp[side], maxHp: g.maxHp, items: g.items[side] },
    opp: { hp: g.hp[opp], maxHp: g.maxHp, items: g.items[opp] },
    remaining: { live: g.remaining.live, blank: g.remaining.blank },
    total: g.shells.length,
    known: knownArr(g, side),
    sawed: g.sawed[side],
    oppCuffed: g.cuffs[opp],
    oppCuffCd: g.cuffCd[opp],
    meHealBlocked: g.blackout[side],
    oppHealBlocked: g.blackout[opp],
  };
}

// Fixed reference bot for the PLAYER — a standard table player: heals, uses magnifier, saw/cuffs on a KNOWN live shell,
// probability judgement on unknown chambers. No phone/invert steal combos and no intentional mistakes.
function referenceBot(view) {
  const K = knowledgeView(view);
  const me = view.me, op = view.opp;
  const it = me.items;
  const has = (k) => (it[k] || 0) > 0;
  const p0 = K.p0, known0 = K.know[0];
  const oppHp = op.hp, myHp = me.hp, maxHp = me.maxHp;
  const dmg = view.sawed ? 2 : 1;
  const cuffsOk = has('cuffs') && !view.oppCuffed && !view.oppCuffCd;
  const item = (key, extra) => Object.assign({ action: 'item', key, stealKey: null, target: null }, extra || {});
  const shoot = (target) => ({ action: 'shoot', target });
  if (has('charge') && !view.meHealBlocked && myHp < maxHp) return item('charge');
  if (has('magnifier') && known0 === null) return item('magnifier');
  if (known0 === 'L') {
    if (has('saw') && !view.sawed && oppHp >= 2) return item('saw');
    if (cuffsOk && oppHp > dmg) return item('cuffs');
    return shoot('player');
  }
  if (known0 === 'B') return shoot('dealer');
  if (cuffsOk && p0 >= 0.5 && oppHp > dmg) return item('cuffs');
  if (has('saw') && !view.sawed && p0 >= 0.75 && oppHp >= 2) return item('saw');
  if (oppHp <= dmg && p0 >= 0.4) return shoot('player');
  return p0 >= 0.5 ? shoot('player') : shoot('dealer');
}

function shiftShells(g, removedType) {
  g.remaining[removedType === 'L' ? 'live' : 'blank'] -= 1;
  g.shells.shift();
  g.seen.player = null; g.seen.dealer = null;
  for (const side of ['player', 'dealer']) {
    const pr = g.pred[side];
    if (pr) {
      pr.idx -= 1;
      if (pr.idx < 0) g.pred[side] = null;
      else if (pr.idx === 0) { g.seen[side] = pr.type; g.pred[side] = null; }
    }
  }
}

function damage(g, target, dmg) {
  // R3 wire-cut: a hit that leaves a seat at 2 or fewer charges cuts the wire → HP fixed at 1, no healing, next hit kills
  g.hp[target] = Math.max(0, g.hp[target] - dmg);
  if (g.hp[target] > 0 && g.hp[target] <= 2 && !g.blackout[target]) {
    g.hp[target] = 1;
    g.blackout[target] = true;
  }
}

function applyPill(g, side) {
  const good = g.rnd() < 0.5;
  if (good) {
    if (!g.blackout[side]) g.hp[side] = Math.min(g.maxHp, g.hp[side] + 2);
  } else {
    damage(g, side, 1);
    return g.hp[side] <= 0;
  }
  return false;
}

function applySteal(g, side, stolen) {
  const opp = side === 'player' ? 'dealer' : 'player';
  g.items[opp][stolen] -= 1;
  // stolen item is used immediately by the thief
  return applyItem(g, side, stolen, true);
}

// returns { reloaded?: boolean, died?: bool }
function applyItem(g, side, key, stolen = false) {
  if (!stolen) g.items[side][key] -= 1;
  const opp = side === 'player' ? 'dealer' : 'player';
  const n = g.shells.length;
  if (key === 'charge') {
    if (!g.blackout[side]) g.hp[side] = Math.min(g.maxHp, g.hp[side] + 1);
    return {};
  }
  if (key === 'pill') return { died: applyPill(g, side) };
  if (key === 'magnifier') { g.seen[side] = g.shells[0]; return {}; }
  if (key === 'phone') {
    if (n <= 1) return {}; // "How unfortunate…" — item consumed, nothing learned
    const idx = 1 + Math.floor(g.rnd() * (n - 1));
    g.pred[side] = { idx, type: g.shells[idx] };
    return {};
  }
  if (key === 'cuffs') { if (!g.cuffs[opp]) g.cuffs[opp] = true; return {}; }
  if (key === 'saw') { if (g.seen[side] !== 'B') g.sawed[side] = true; return {}; }
  if (key === 'steal') return {};
  if (key === 'invert') {
    if (n) {
      const old = g.shells[0];
      const neu = old === 'L' ? 'B' : 'L';
      g.shells[0] = neu;
      g.remaining[old === 'L' ? 'live' : 'blank'] -= 1;
      g.remaining[neu === 'L' ? 'live' : 'blank'] += 1;
      for (const s of ['player', 'dealer']) {
        if (g.seen[s] !== null) g.seen[s] = g.seen[s] === 'L' ? 'B' : 'L';
        if (g.pred[s] && g.pred[s].idx === 0) g.pred[s].type = g.pred[s].type === 'L' ? 'B' : 'L';
      }
      if (g.seen[side] === null) g.seen[side] = null;
    }
    return {};
  }
  if (key === 'drink') {
    if (!n) return {};
    const ej = g.shells[0];
    shiftShells(g, ej);
    if (g.shells.length === 0) { reload(g); return { reloaded: true }; }
    return {}; // turn continues for the user
  }
  return {};
}

function playGame(diff, rnd) {
  const g = makeGame(rnd);
  g.diff = diff;
  drawLoad(g);
  g.turn = 'player';
  for (let step = 0; step < 600; step++) {
    // cuffs skip at turn start
    const seat = g.turn;
    if (g.cuffs[seat]) {
      g.cuffs[seat] = false;
      g.cuffCd[seat] = true;
      g.turn = seat === 'player' ? 'dealer' : 'player';
      continue;
    }
    g.cuffCd[seat] = false; // a real turn starts → cuff lock clears
    g.turns += 1;
    const view = buildView(g, seat);
    const plan = seat === 'dealer' ? aiDecide(view, rnd) : referenceBot(view);
    if (plan.action === 'item') {
      let key = plan.key;
      if (key === 'steal') {
        const opp = seat === 'player' ? 'dealer' : 'player';
        let stolen = plan.stealKey;
        if (!stolen || !(g.items[opp][stolen] > 0)) {
          const cands = ['charge', 'cuffs', 'saw', 'invert', 'magnifier', 'phone', 'drink', 'pill'].filter((k) =>
            g.items[opp][k] > 0 && !(k === 'cuffs' && (g.cuffs[opp] || g.cuffCd[opp])));
          stolen = cands[0] || null;
        }
        g.items[seat].steal -= 1;
        if (stolen) {
          const r = applySteal(g, seat, stolen);
          if (r && r.died) return finish(g, seat === 'player' ? 'dealer' : 'player');
        }
      } else {
        const r = applyItem(g, seat, key);
        if (r && r.died) return finish(g, seat === 'player' ? 'dealer' : 'player');
      }
      if (g.hp.player <= 0 || g.hp.dealer <= 0) return finish(g, g.hp.player <= 0 ? 'dealer' : 'player');
      continue;
    }
    // shoot — plan.target is RELATIVE to the shooter: 'player' = opponent, 'dealer' = self
    // (dealerDecide in buckshot.js returns absolute names where the dealer's opponent IS the player)
    const absTarget = plan.target === 'dealer' ? seat : (seat === 'player' ? 'dealer' : 'player');
    const shell = g.shells[0];
    const sawed = g.sawed[seat];
    const dm = sawed ? 2 : 1;
    if (shell === 'B' && seat === 'dealer' && absTarget === 'dealer') { /* dealer self-BLANK keeps the saw */ }
    else g.sawed[seat] = false;
    shiftShells(g, shell);
    if (shell === 'L') damage(g, absTarget, dm);
    if (g.hp.player <= 0) return finish(g, 'dealer');
    if (g.hp.dealer <= 0) return finish(g, 'player');
    const keep = absTarget === seat && shell === 'B';
    if (g.shells.length === 0) { reload(g); continue; }
    if (!keep) g.turn = seat === 'player' ? 'dealer' : 'player';
  }
  return finish(g, g.hp.player < g.hp.dealer ? 'dealer' : 'player');
}

function finish(g, winner) { return { winner, turns: g.turns, hp: Object.assign({}, g.hp) }; }

export function runSimulation(games = 1000, seed = 20261227) {
  const GAMES = Math.max(1, Number(games) || 1000);
  const rnd = mulberry32(Number(seed) || 20261227);
  const results = [];
  for (const diff of AI_DIFFS) {
    let dw = 0, pw = 0, turns = 0;
    for (let i = 0; i < GAMES; i++) {
      const r = playGame(diff, rnd);
      if (r.winner === 'dealer') dw++; else pw++;
      turns += r.turns;
    }
    results.push({ diff, games: GAMES, dealerWins: dw, playerWins: pw, dealerWinRate: +(dw / GAMES).toFixed(4), playerWinRate: +(pw / GAMES).toFixed(4), avgTurns: +(turns / GAMES).toFixed(1) });
  }
  return { seed: Number(seed) || 20261227, gamesPerDiff: GAMES, rules: 'standard duel · HP 6/6 · R3 wire-cut · 4 items/reload · 9-item pool + DoN caps · R3 loads · player = fixed reference bot', results };
}
