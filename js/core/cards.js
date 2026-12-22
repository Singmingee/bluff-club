// BLUFF CLUB — shared playing-card renderer (authentic pips for A–10, court emblems for J/Q/K)

export const SUITS = {
  s: { sym: '♠', red: false, name: '스페이드' },
  h: { sym: '♥', red: true, name: '하트' },
  d: { sym: '♦', red: true, name: '다이아' },
  c: { sym: '♣', red: false, name: '클럽' },
};
const SUIT_KEYS = ['s', 'h', 'd', 'c'];

export function rankLabel(r) {
  if (r === 1) return 'A';
  if (r === 11) return 'J';
  if (r === 12) return 'Q';
  if (r === 13) return 'K';
  return String(r);
}

export function makeDeck() {
  const out = [];
  for (const s of SUIT_KEYS) {
    for (let r = 1; r <= 13; r++) out.push({ r, s });
  }
  return out;
}

// Authentic standard pip positions (x%, y% inside the inner pip field).
const PIP_LAYOUT = {
  1: [[50, 50]],
  2: [[50, 2], [50, 98]],
  3: [[50, 2], [50, 50], [50, 98]],
  4: [[24, 2], [76, 2], [24, 98], [76, 98]],
  5: [[24, 2], [76, 2], [50, 50], [24, 98], [76, 98]],
  6: [[24, 2], [76, 2], [24, 50], [76, 50], [24, 98], [76, 98]],
  7: [[24, 2], [76, 2], [50, 26], [24, 50], [76, 50], [24, 98], [76, 98]],
  8: [[24, 2], [76, 2], [50, 26], [24, 50], [76, 50], [50, 74], [24, 98], [76, 98]],
  9: [[24, 2], [76, 2], [24, 33], [76, 33], [50, 50], [24, 67], [76, 67], [24, 98], [76, 98]],
  10: [[24, 2], [76, 2], [50, 18], [24, 33], [76, 33], [24, 67], [76, 67], [50, 82], [24, 98], [76, 98]],
};

export function isCourt(r) {
  return r === 11 || r === 12 || r === 13;
}

// Inner face (corners + pips/court) reused by BOTH the shared pcard face and Indian Poker cards.
export function faceInnerHTML(rankNum, suitKey) {
  const su = SUITS[suitKey] || SUITS.s;
  const r = Math.max(1, Math.min(13, Number(rankNum) || 1));
  const lab = rankLabel(r);
  const corners = `
    <div class="pc-corner tl"><b>${lab}</b><i>${su.sym}</i></div>
    <div class="pc-corner br"><b>${lab}</b><i>${su.sym}</i></div>`;
  if (isCourt(r)) {
    const title = r === 11 ? 'JACK' : r === 12 ? 'QUEEN' : 'KING';
    return `${corners}
    <div class="pc-court">
      <span class="pc-court-frame"></span>
      <span class="pc-court-orn tl">♦</span>
      <span class="pc-court-orn br">♦</span>
      <span class="pc-court-rank">${lab}</span>
      <span class="pc-court-suit">${su.sym}</span>
      <span class="pc-court-band en">${title}</span>
    </div>`;
  }
  const layout = PIP_LAYOUT[r] || PIP_LAYOUT[1];
  const many = r >= 7;
  const pips = layout
    .map(([x, y]) => `<i class="pc-pip${r === 1 ? ' ace' : ''}${y > 50 ? ' flip' : ''}" style="left:${x}%;top:${y}%">${su.sym}</i>`)
    .join('');
  return `${corners}<div class="pc-pips${many ? ' many' : ''}" data-rank="${r}" data-count="${layout.length}">${pips}</div>`;
}

export function cardFaceHTML(card) {
  const su = SUITS[card.s] || SUITS.s;
  const color = su.red ? 'red' : 'black';
  const court = isCourt(card.r) ? ' court' : '';
  return `<div class="pcv pcard-face ${color}${court}" data-r="${card.r}" data-s="${card.s}">${faceInnerHTML(card.r, card.s)}</div>`;
}

// Indian Poker (ranks 1–10, suitless deck): map each rank to a decorative suit so cards still
// look like real playing cards with authentic pips. Red/black alternates.
export function indianSuitFor(rank) {
  return SUIT_KEYS[(Math.max(1, Number(rank) || 1) - 1) % SUIT_KEYS.length];
}

export function indianCardFaceHTML(rank) {
  const suitKey = indianSuitFor(rank);
  const su = SUITS[suitKey];
  const r = Math.max(1, Math.min(10, Number(rank) || 1));
  return `<div class="pcv pcard-face ${su.red ? 'red' : 'black'} ip-pc-face">${faceInnerHTML(r, suitKey)}</div>`;
}

export function cardBackHTML() {
  return `<div class="pcv pcard-back"><div class="pcb-frame"><span class="pcb-suit">♠</span></div></div>`;
}

function innerHTMLFor(card, opts = {}) {
  if (opts.flip) {
    // back shown first, flips to front
    return `<div class="pc-in"><div class="pc-face back">${cardBackHTML()}</div><div class="pc-face front">${cardFaceHTML(card)}</div></div>`;
  }
  if (opts.back) return cardBackHTML();
  return cardFaceHTML(card);
}

export function cardHTML(card, opts = {}) {
  const cls = `pcard ${opts.flip ? 'flip' : ''} ${opts.cls || ''}`;
  const style = opts.width ? ` style="--cw:${opts.width}"` : '';
  return `<div class="${cls}"${style}>${innerHTMLFor(card, opts)}</div>`;
}

export function cardEl(card, opts = {}) {
  const el = document.createElement('div');
  el.className = `pcard ${opts.flip ? 'flip' : ''} ${opts.cls || ''}`;
  if (opts.width) el.style.setProperty('--cw', opts.width);
  el.innerHTML = innerHTMLFor(card, opts);
  return el;
}

export function flipCard(el) {
  el.classList.add('flipped');
}
