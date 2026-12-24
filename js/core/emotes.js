// BLUFF CLUB v2.7 #33263/#33534/#33678 — Simply Expressive (CC0) reaction emotes
// 24 pixel-art emotions × 3 packs: basic (free) · monster_01 red devil (45,000) · monster_02 pale skull (75,000).
// Owned packs only are selectable; locked packs show a lock. Messages travel over room chat as [[e:pack:emotion]].

import { esc } from './util.js?v=3.4.1';
import { icon } from './icons.js?v=3.4.1';

export const EMOTIONS = [
  'amazed', 'angry', 'awkward', 'blank', 'clown', 'cool', 'crying', 'curious', 'dead', 'frown', 'greedy', 'kiss',
  'laugh', 'laughcry', 'love', 'melting', 'nerd', 'nervous', 'pensive', 'sick', 'smile', 'sweatsmile', 'unimpressed', 'wink',
];
export const EMOTE_KR = {
  amazed: '놀람', angry: '분노', awkward: '어색', blank: '무표정', clown: '광대', cool: '쿨', crying: '울음', curious: '궁금',
  dead: '탈락', frown: '시무룩', greedy: '욕심', kiss: '키스', laugh: '폭소', laughcry: '웃다 울음', love: '하트', melting: '녹음',
  nerd: '안경', nervous: '긴장', pensive: '생각', sick: '토함', smile: '미소', sweatsmile: '식은땀', unimpressed: '썩소', wink: '윙크',
};
export const EMOTE_PACKS = [
  { id: 'basic', shopId: 'basic', name: '기본 표정 팩', short: '기본', dir: 'assets/emotes/normal' },
  { id: 'monster_01', shopId: 'devil', name: '붉은 악마 팩', short: '악마', dir: 'assets/emotes/monster_01' },
  { id: 'monster_02', shopId: 'skull', name: '창백한 해골 팩', short: '해골', dir: 'assets/emotes/monster_02' },
];
const COOLDOWN_MS = 1200;

export function emotePack(id) {
  return EMOTE_PACKS.find((p) => p.id === id) || EMOTE_PACKS[0];
}
export function emoteSrc(packId, emo) {
  const p = emotePack(packId);
  const e = EMOTIONS.includes(emo) ? emo : 'smile';
  return `${p.dir}/${e}.png`;
}
export function ownedEmotePacks(profile) {
  const owned = (profile && profile.shop && profile.shop.owned && profile.shop.owned.emote) || ['basic'];
  return EMOTE_PACKS.filter((p) => owned.includes(p.shopId) || owned.includes(p.id));
}
export function encodeEmote(packId, emo) {
  return `[[e:${emotePack(packId).id}:${EMOTIONS.includes(emo) ? emo : 'smile'}]]`;
}
export function parseEmote(text) {
  const m = /^\[\[e:([a-z0-9_]+):([a-z]+)\]\]$/.exec(String(text || '').trim());
  if (!m) return null;
  if (!EMOTE_PACKS.some((p) => p.id === m[1])) return null;
  if (!EMOTIONS.includes(m[2])) return null;
  return { pack: m[1], emo: m[2] };
}
export function emoteImgHTML(packId, emo, size = 34) {
  return `<img src="${esc(emoteSrc(packId, emo))}" width="${size}" height="${size}" alt="${esc(EMOTE_KR[emo] || emo)}" draggable="false" loading="lazy">`;
}

// Full picker widget: trigger button + floating panel (owned packs selectable, locked packs dimmed).
export function createEmotePicker({ state, audio, onPick = null, label = '이모지', placement = 'up' } = {}) {
  let open = false;
  let tab = null; // selected pack id (viewing)
  let lastSentAt = 0;
  let destroyed = false;
  const el = document.createElement('div');
  el.className = 'emote-picker';
  el.innerHTML = `
    <button type="button" class="emote-btn" data-emote="toggle" aria-expanded="false" title="반응 이모지 보내기">${icon('emote', 14)} <span>${esc(label)}</span></button>
    <div class="emote-panel" role="dialog" aria-label="반응 이모지 선택기">
      <div class="emote-panel-head"><b>REACTION · 반응 이모지</b><small>보유한 팩만 사용 가능</small></div>
      <div class="emote-pack-tabs"></div>
      <div class="emote-grid"></div>
    </div>`;
  const panel = el.querySelector('.emote-panel');
  if (placement === 'down') {
    panel.style.bottom = 'auto';
    panel.style.top = 'calc(100% + 8px)';
  }
  const tabsEl = el.querySelector('.emote-pack-tabs');
  const gridEl = el.querySelector('.emote-grid');
  const btnEl = el.querySelector('.emote-btn');

  function ownedIds() { return ownedEmotePacks(state.profile).map((p) => p.id); }
  function activeTab() {
    const owned = ownedIds();
    if (tab && owned.includes(tab)) return tab;
    const eq = state.profile && state.profile.shop && state.profile.shop.equipped && state.profile.shop.equipped.emote;
    const eqPack = EMOTE_PACKS.find((p) => p.id === eq || p.shopId === eq);
    if (eqPack && owned.includes(eqPack.id)) { tab = eqPack.id; return tab; }
    tab = owned[0] || 'basic';
    return tab;
  }
  function renderPanel() {
    const owned = ownedIds();
    const cur = activeTab();
    tabsEl.innerHTML = EMOTE_PACKS.map((p) => {
      const has = owned.includes(p.id);
      return `<button type="button" class="emote-pack-tab ${p.id === cur ? 'active' : ''} ${has ? '' : 'locked'}" data-emote-tab="${p.id}" ${has ? '' : 'disabled title="상점에서 잠금 해제"'}>${has ? esc(p.short) : icon('lock', 10) + ' ' + esc(p.short)}</button>`;
    }).join('');
    gridEl.innerHTML = EMOTIONS.map((e) => `<button type="button" class="emote-cell" data-emote-send="${e}" title="${esc(EMOTE_KR[e] || e)}"><img src="${esc(emoteSrc(cur, e))}" alt="${esc(EMOTE_KR[e] || e)}" draggable="false"></button>`).join('');
  }
  function setOpen(next) {
    open = !!next;
    panel.classList.toggle('open', open);
    btnEl.setAttribute('aria-expanded', String(open));
    if (open) { renderPanel(); }
  }
  function onDocClick(e) {
    if (!open) return;
    if (el.contains(e.target)) return;
    setOpen(false);
  }
  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-emote]');
    if (t) {
      e.preventDefault();
      e.stopPropagation();
      try { audio && audio.click && audio.click(); } catch (_) {}
      setOpen(!open);
      return;
    }
    const tb = e.target.closest('[data-emote-tab]');
    if (tb && !tb.disabled) {
      e.preventDefault();
      e.stopPropagation();
      try { audio && audio.click && audio.click(); } catch (_) {}
      tab = tb.getAttribute('data-emote-tab');
      renderPanel();
      return;
    }
    const sendBtn = e.target.closest('[data-emote-send]');
    if (sendBtn) {
      e.preventDefault();
      e.stopPropagation();
      const now = Date.now();
      if (now - lastSentAt < COOLDOWN_MS) return; // cooldown
      lastSentAt = now;
      const cur = activeTab();
      const emo = sendBtn.getAttribute('data-emote-send');
      sendBtn.classList.add('active');
      setTimeout(() => { try { sendBtn.classList.remove('active'); } catch (_) {} }, 180);
      try { audio && audio.click && audio.click(); } catch (_) {}
      if (typeof onPick === 'function') { try { onPick(cur, emo); } catch (_) {} }
      setOpen(false);
    }
  });
  if (typeof document !== 'undefined') document.addEventListener('click', onDocClick, true);

  return {
    el,
    setOpen,
    close: () => setOpen(false),
    isOpen: () => open,
    renderPanel,
    destroy() {
      destroyed = true;
      if (typeof document !== 'undefined') document.removeEventListener('click', onDocClick, true);
      try { el.remove(); } catch (_) {}
    },
  };
}
