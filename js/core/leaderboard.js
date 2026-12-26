// BLUFF CLUB — real-player leaderboard (no fake HOUSE / tester rows).
// - Local accounts on this browser (localStorage profiles) + real players synced at
//   Firebase RTDB `/bluffClub/leaderboard/{norm}`.
// - Test / bot / dummy accounts are filtered out everywhere.
// - If fewer than 2 real players exist, the UI shows a sleek VIP empty-rank prompt.

import { Storage } from './storage.js?v=3.5.5';
import { fbBase } from '../multi/net.js?v=3.5.5';

export const EMPTY_RANK_MSG = '아직 친구 기록이 없어요 — 첫 1위를 지켜 보세요!';
const IGNORE_NORM = /^(test|tester|bot|dummy|fake|qa|sample|house|guest|guest_)/i;
const IGNORE_NAME = /(test\s*player|tester|house\s*(ai|bot)?|dummy|fake\s*player|테스터|봇\s*계정)/i;

export function isRankedPlayer(p) {
  if (!p) return false;
  if (p.bot === true) return false;
  const norm = String(p.norm || '').trim().toLowerCase();
  if (!norm || norm === 'guest') return false;
  if (IGNORE_NORM.test(norm)) return false;
  const name = String(p.name || p.nickname || p.username || '').trim();
  if (!name) return false;
  if (IGNORE_NAME.test(name)) return false;
  return true;
}

function qaFlag(name) {
  try {
    return !!(globalThis.__BLUFF_QA__ && globalThis.__BLUFF_QA__[name]);
  } catch (_) {
    return false;
  }
}

function rowFrom(p) {
  return {
    norm: String(p.norm || '').toLowerCase(),
    name: String(p.name || p.nickname || 'PLAYER').slice(0, 12),
    net: Math.round(Number(p.net) || 0),
    wins: Math.max(0, Math.round(Number(p.wins) || 0)),
    played: Math.max(0, Math.round(Number(p.played) || 0)),
    updatedAt: Number(p.updatedAt) || 0,
    me: false,
  };
}

function localPlayers() {
  const out = [];
  for (const acc of Storage.allAccounts()) {
    const prof = acc.profile || {};
    const base = {
      norm: acc.norm,
      username: acc.username,
      name: prof.nickname || acc.username,
      net: prof.lbMe ? prof.lbMe.net : 0,
      wins: prof.lbMe ? prof.lbMe.wins : 0,
      played: prof.lbMe ? prof.lbMe.played : 0,
      updatedAt: prof.updatedAt || acc.updatedAt || 0,
    };
    if (isRankedPlayer(base)) out.push(rowFrom(base));
  }
  return out;
}

let adapter = null;

export function setLeaderboardAdapter(next) {
  if (next && typeof next.fetchTop === 'function') {
    adapter = next;
    return true;
  }
  adapter = null;
  return false;
}

export function getLeaderboardAdapter() {
  return adapter;
}

async function fetchCloud() {
  if (qaFlag('noCloudRank')) return [];
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    let data = null;
    try {
      const res = await fetch(`${fbBase()}/leaderboard.json`, { cache: 'no-store', signal: ctrl.signal });
      if (!res.ok) return [];
      data = await res.json();
    } finally {
      clearTimeout(timer);
    }
    if (!data || typeof data !== 'object') return [];
    const out = [];
    for (const [key, raw] of Object.entries(data)) {
      if (!raw || typeof raw !== 'object') continue;
      const base = {
        norm: raw.norm || key,
        username: raw.username || key,
        name: raw.name || raw.nickname || raw.username || '',
        net: raw.net,
        wins: raw.wins,
        played: raw.played,
        updatedAt: raw.updatedAt,
        bot: raw.bot === true,
      };
      if (isRankedPlayer(base)) out.push(rowFrom(base));
    }
    return out;
  } catch (_) {
    return [];
  }
}

// Merge local + cloud real players, dedupe by norm (newest updatedAt wins), sort by net.
export async function fetchLeaderboard(me, opts = {}) {
  const map = new Map();
  let local = [];
  if (adapter) {
    try {
      const top = (await adapter.fetchTop(10)) || [];
      local = top.filter((r) => isRankedPlayer(r)).map(rowFrom);
    } catch (_) {
      local = [];
    }
  } else {
    local = localPlayers();
  }
  for (const r of local) if (r.norm) map.set(r.norm, r);

  const cloud = opts.cloud === false ? [] : await fetchCloud();
  for (const r of cloud) {
    if (!r.norm) continue;
    const cur = map.get(r.norm);
    if (!cur || (Number(r.updatedAt) || 0) > (Number(cur.updatedAt) || 0)) map.set(r.norm, r);
  }

  const myNorm = me && me.norm ? String(me.norm).toLowerCase() : null;
  if (myNorm && me && !map.has(myNorm)) {
    const base = { norm: myNorm, username: me.username, name: me.nickname || 'YOU', net: me.net, wins: me.wins, played: me.played };
    if (isRankedPlayer(base)) map.set(myNorm, rowFrom(base));
  }

  const rows = Array.from(map.values());
  if (myNorm) for (const r of rows) r.me = r.norm === myNorm;
  rows.sort((a, b) => b.net - a.net || b.wins - a.wins || b.played - a.played || a.name.localeCompare(b.name));
  const total = rows.length;
  const top = rows.slice(0, 10);
  return { rows: top, total, me: rows.find((r) => r.me) || null };
}

// ---------- Sync current real player to Firebase `/bluffClub/leaderboard/{norm}` ----------

let pushTimer = null;
let pendingMe = null;

export function queueLeaderboardSync(me) {
  if (!me || !me.norm) return;
  if (qaFlag('noCloudPush')) return;
  pendingMe = me;
  if (pushTimer) return;
  pushTimer = setTimeout(() => {
    pushTimer = null;
    const data = pendingMe;
    pendingMe = null;
    if (data) submitLeaderboard(data);
  }, 700);
}

// v2.1 #28182: one-time cloud cleanup of cumulative profit/loss stats.
// - Guarded by the RTDB marker `/bluffClub/meta/statsResetV21` so a device that first opens v2.1
//   later never wipes new v2.1 matches again.
// - Zeroes net/wins/played on every real player's row (identity + name kept) and deletes
//   leftover test / dummy / bot rows. Best-effort: failures never block the local reset.
export async function resetCloudLeaderboardV21() {
  if (qaFlag('noCloudPush')) return false;
  try {
    const ctrl0 = new AbortController();
    const timer0 = setTimeout(() => ctrl0.abort(), 3500);
    try {
      const m = await fetch(`${fbBase()}/meta/statsResetV21.json`, { cache: 'no-store', signal: ctrl0.signal });
      if (m.ok) {
        const mv = await m.json();
        if (mv) return false;
      }
    } catch (_) {
    } finally {
      clearTimeout(timer0);
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    let data = null;
    try {
      const res = await fetch(`${fbBase()}/leaderboard.json`, { cache: 'no-store', signal: ctrl.signal });
      if (!res.ok) return false;
      data = await res.json();
    } finally {
      clearTimeout(timer);
    }
    if (data && typeof data === 'object') {
      for (const [key, raw] of Object.entries(data)) {
        if (!raw || typeof raw !== 'object') continue;
        const norm = String(raw.norm || key).toLowerCase();
        const url = `${fbBase()}/leaderboard/${encodeURIComponent(key)}.json`;
        const base = {
          norm,
          username: raw.username || norm,
          name: raw.name || raw.nickname || raw.username || '',
          bot: raw.bot === true,
        };
        try {
          if (!isRankedPlayer(base)) {
            await fetch(url, { method: 'DELETE' });
          } else {
            const clean = {
              norm,
              username: base.username,
              name: base.name,
              net: 0,
              wins: 0,
              played: 0,
              updatedAt: Date.now(),
            };
            await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(clean) });
          }
        } catch (_) {}
      }
    }
    try {
      await fetch(`${fbBase()}/meta/statsResetV21.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ at: Date.now() }),
      });
    } catch (_) {}
    return true;
  } catch (_) {
    return false;
  }
}

export async function submitLeaderboard(me) {
  if (!me || !me.norm) return false;
  if (qaFlag('noCloudPush')) return false;
  const base = {
    norm: String(me.norm).toLowerCase(),
    username: me.username || me.norm,
    name: me.nickname || me.name || me.username || 'PLAYER',
    net: Math.round(Number(me.net) || 0),
    wins: Math.max(0, Math.round(Number(me.wins) || 0)),
    played: Math.max(0, Math.round(Number(me.played) || 0)),
    updatedAt: Date.now(),
  };
  if (!isRankedPlayer(base)) return false;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    try {
      const res = await fetch(`${fbBase()}/leaderboard/${encodeURIComponent(base.norm)}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(base),
        signal: ctrl.signal,
      });
      return res.ok;
    } finally {
      clearTimeout(timer);
    }
  } catch (_) {
    return false;
  }
}
