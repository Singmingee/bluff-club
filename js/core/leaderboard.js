// BLUFF CLUB — leaderboard with pluggable adapter.
// Local mode: house AI benchmarks + the current player's persisted record (localStorage, per account).
// Firebase-ready: call setLeaderboardAdapter({ fetchTop, submit }) after creating a
// Realtime DB / Firestore backend. See README ("Firebase 연결") for a ready-made snippet.

export const HOUSE_ROWS = [
  { name: 'DICE DEVIL', net: 18400, wins: 31, bot: true },
  { name: 'LUCKY LOU', net: 9750, wins: 24, bot: true },
  { name: 'BLUFF BARON', net: 4200, wins: 17, bot: true },
  { name: 'QUEEN OF HEARTS', net: 1150, wins: 9, bot: true },
  { name: 'ALL-IN ANNIE', net: -2300, wins: 6, bot: true },
];

const LocalAdapter = {
  async fetchTop(limit = 10) {
    return HOUSE_ROWS.slice(0, limit);
  },
  async submit() {
    return true;
  },
};

let adapter = LocalAdapter;

export function setLeaderboardAdapter(next) {
  if (next && typeof next.fetchTop === 'function') {
    adapter = next;
    return true;
  }
  return false;
}

export function getLeaderboardAdapter() {
  return adapter;
}

export async function fetchLeaderboard(me) {
  let top = [];
  try {
    top = (await adapter.fetchTop(10)) || [];
  } catch (_) {
    top = HOUSE_ROWS.slice();
  }
  const rows = top.map((r) => ({ name: r.name || r.nickname || 'RIVAL', net: Number(r.net) || 0, wins: Number(r.wins) || 0, bot: !!r.bot }));
  if (me) {
    rows.push({ name: me.nickname || 'YOU', net: Number(me.net) || 0, wins: Number(me.wins) || 0, me: true });
  }
  rows.sort((a, b) => b.net - a.net || b.wins - a.wins);
  return rows.slice(0, 7);
}

export function submitLeaderboard(me) {
  try {
    adapter.submit(me);
  } catch (_) {}
}
