// ─────────────────────────────────────────────────────────────────────────────
// DEBT PIT v2.5.2 — 208종 레트로 CRT / 도트 아이콘 스프라이트 (런타임 생성 · 파일 0B 추가 다운로드)
//   · 일반·상점 192 + 성역 11 + 시체 조각 5 = 208종 · id 해시로 전부 고유 패턴 (20×20 도트)
//   · 등급 테두리 색 · 태그 팔레트 · 스캔라인 · 종류별 코너 마크(버튼=■, 즉발=★, 성역=✚, 시체=≍)
// ─────────────────────────────────────────────────────────────────────────────
import { CHARM, RARITY } from './data.js';

const S = 20;
const cache = new Map();
const TAG_PALETTE = {
  '스핀': '#ffb84a', '행운': '#ffe066', '천장': '#9aa7b8', '확률': '#6ee7ff', '성장': '#7dff9a', '패턴': '#ff8fd0',
  '패턴확정': '#d0a6ff', '배수': '#ffd15c', '재발동': '#8be3ff', '이자': '#ffd76a', '코인': '#ffcf5a', '티켓': '#c7ff6a',
  '상점': '#ffa3d1', '전화': '#9fd0ff', '저주': '#ff5c6a', '저주방어': '#a8e6ff', '저주역이용': '#ff7a8a', '충전': '#ffe98a',
  '슬롯': '#b7c4d6', '콤보': '#ffad5c', '폭발': '#ff6b4a', '도박': '#ff7d7d', '재롤': '#9ae6c8', '생존': '#7fe6b0',
  '성역': '#fff3c4', '즉발': '#ffd15c', '라운드': '#ffc88a', '데드라인': '#ffb36b', '폐기': '#b08cff', '7주기': '#9bd0ff',
  '역발상': '#c9a6ff', '수정자': '#c8a2ff', '시체': '#d9c9a3', '잭팟': '#ff6b4a', '반복': '#8be3ff', '축전': '#ffe98a',
  '연쇄': '#6ef0c8', '징표': '#ffd76a', '황금': '#ffd15c', '권표': '#c7ff6a', '각인': '#d0a6ff',
};

function h32(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function tagColor(def) {
  for (const t of (def.tags || [])) if (TAG_PALETTE[t]) return TAG_PALETTE[t];
  return (RARITY[def.rarity] || RARITY.normal).color;
}

export function charmIconCanvas(id) {
  const def = CHARM[id];
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const g = c.getContext('2d');
  if (!def) { g.fillStyle = '#0b0b0e'; g.fillRect(0, 0, S, S); return c; }
  const rng = mulberry(h32(id) || 7);
  const col = tagColor(def);
  const rcol = (RARITY[def.rarity] || RARITY.normal).color;
  // CRT background
  g.fillStyle = '#08080b'; g.fillRect(0, 0, S, S);
  const grad = g.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, 'rgba(255,255,255,.07)'); grad.addColorStop(0.45, 'rgba(255,255,255,0)'); grad.addColorStop(1, 'rgba(0,0,0,.35)');
  g.fillStyle = grad; g.fillRect(1, 1, S - 2, S - 2);
  // inner 12×12 symmetric pixel glyph (6 unique columns × 12 rows, mirrored)
  const W = 6, H = 12, ox = 4, oy = 4;
  const pal = [col, rcol, '#f4ecd8'];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const edge = (y === 0 || y === H - 1) && x > 0 && x < W - 1;
      const p = rng();
      const density = 0.34 + ((y > 2 && y < 9) ? 0.18 : 0);
      let on = p < density;
      if ((x === 0 || x === W - 1) && rng() < 0.5) on = false;
      if (edge) on = p < 0.5;
      if (!on) continue;
      g.fillStyle = pal[Math.floor(rng() * pal.length)];
      g.globalAlpha = 0.72 + rng() * 0.28;
      g.fillRect(ox + x, oy + y, 1, 1);
      g.fillRect(ox + (W * 2 - 1 - x), oy + y, 1, 1);
    }
  }
  g.globalAlpha = 1;
  // center highlight (CRT shine)
  if (rng() < 0.6) { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(ox + 2 + Math.floor(rng() * 2), oy + 2, 1, 1); }
  // scanlines
  g.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 1; y < S; y += 2) g.fillRect(0, y, S, 1);
  // rarity frame (1px) + corners
  g.strokeStyle = rcol; g.lineWidth = 1; g.strokeRect(0.5, 0.5, S - 1, S - 1);
  g.fillStyle = rcol; g.fillRect(0, 0, 2, 1); g.fillRect(0, 0, 1, 2); g.fillRect(S - 2, S - 1, 2, 1); g.fillRect(S - 1, S - 2, 1, 2);
  // kind mark (top-right 3×3)
  const k = def.type === 'button' ? 'button' : (def.kind || 'passive');
  g.fillStyle = k === 'button' ? '#ff5c4a' : k === 'instant' ? '#ffe066' : k === 'sacred' ? '#fffbe0' : k === 'curse' ? '#ff2a3c' : k === 'corpse' ? '#d9c9a3' : '#6f7680';
  if (k === 'button') { g.fillRect(S - 5, 2, 3, 3); }
  else if (k === 'instant') { g.fillRect(S - 4, 2, 1, 3); g.fillRect(S - 5, 3, 3, 1); }
  else if (k === 'sacred') { g.fillRect(S - 4, 2, 1, 3); g.fillRect(S - 5, 3, 3, 1); g.fillStyle = '#ffe9a3'; g.fillRect(S - 4, 3, 1, 1); }
  else if (k === 'curse') { g.fillRect(S - 5, 2, 3, 1); g.fillRect(S - 5, 4, 3, 1); }
  else if (k === 'corpse') { g.fillRect(S - 5, 2, 1, 3); g.fillRect(S - 3, 2, 1, 3); }
  return c;
}

export function charmIcon(id) {
  if (cache.has(id)) return cache.get(id);
  let url = '';
  try { url = charmIconCanvas(id).toDataURL('image/png'); } catch (_) { url = ''; }
  cache.set(id, url);
  return url;
}

export function charmIconTag(id, extra = '') {
  const def = CHARM[id];
  if (!def) return '';
  return `<img class="dp-ci ${extra}" src="${charmIcon(id)}" alt="${def.name}" width="34" height="34" draggable="false">`;
}

export function iconStats() {
  const ids = Object.keys(CHARM);
  const set = new Set(); let max = 0;
  for (const id of ids) { const u = charmIcon(id); if (u) { set.add(u); max = Math.max(max, u.length); } }
  return { total: ids.length, unique: set.size, maxChars: max, size: S };
}
