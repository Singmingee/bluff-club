// BLUFF CLUB — shared playing-card renderer (Hi-Lo Rush)

export const SUITS = {
  s: { sym: '♠', red: false, name: '스페이드' },
  h: { sym: '♥', red: true, name: '하트' },
  d: { sym: '♦', red: true, name: '다이아' },
  c: { sym: '♣', red: false, name: '클럽' },
};

export function rankLabel(r) {
  if (r === 1) return 'A';
  if (r === 11) return 'J';
  if (r === 12) return 'Q';
  if (r === 13) return 'K';
  return String(r);
}

export function makeDeck() {
  const out = [];
  for (const s of ['s', 'h', 'd', 'c']) {
    for (let r = 1; r <= 13; r++) out.push({ r, s });
  }
  return out;
}

export function cardFaceHTML(card) {
  const su = SUITS[card.s] || SUITS.s;
  const lab = rankLabel(card.r);
  const color = su.red ? 'red' : 'black';
  return `<div class="pcv pcard-face ${color}">
    <div class="pc-corner tl"><b>${lab}</b><i>${su.sym}</i></div>
    <div class="pc-center"><span class="pc-rank">${lab}</span><span class="pc-suit">${su.sym}</span></div>
    <div class="pc-corner br"><b>${lab}</b><i>${su.sym}</i></div>
    <div class="pc-val tabular">${card.r}</div>
  </div>`;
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
