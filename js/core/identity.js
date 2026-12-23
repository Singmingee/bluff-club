// BLUFF CLUB v2.5 — shared profile decoration helpers (#31098)
// Avatar (uploaded 128×128 or one of 10 CC0 skull emblems) + title chip + status line,
// rendered consistently across topbar, lobby ranking, presence list, multiplayer rooms, chat.

import { esc } from './util.js?v=3.2.1';
import { SHOP, titleTextOf } from './shop.js?v=3.2.1';

export const SKULL_AVATARS = Array.from({ length: 10 }, (_, i) => `skull_${String(i + 1).padStart(2, '0')}`);

export function skullUrl(id) {
  return `assets/avatars/${id}.webp`;
}

// Resolve the avatar image URL (or '' when the default initial avatar is shown).
export function avatarUrlOf(profile) {
  if (!profile) return '';
  const av = profile.avatar;
  if (av && av.type === 'upload' && profile.avatarImg) return profile.avatarImg;
  if (av && av.type === 'skull' && SKULL_AVATARS.includes(av.id)) return skullUrl(av.id);
  return '';
}

export function avatarHTML(profile, opts = {}) {
  const { cls = '', ring = null, titleId = null, aria = false } = opts;
  const name = (profile && profile.nickname) || '?';
  const url = avatarUrlOf(profile);
  const rid = ring || titleId || (profile && profile.shop && profile.shop.equipped && profile.shop.equipped.title) || 'rookie';
  const inner = url
    ? `<img class="av-img" src="${esc(url)}" alt="" draggable="false">`
    : `<span class="av-initial">${esc(String(name).slice(0, 1).toUpperCase())}</span>`;
  return `<span class="av-ring ring-${esc(rid)} ${esc(cls)}" ${aria ? `role="img" aria-label="${esc(name)} 프로필 사진"` : ''}>${inner}</span>`;
}

// Compact identity payload shared over presence / multiplayer / chat (kept tiny for RTDB).
export function identityPayloadOf(state) {
  const p = state.profile;
  const ti = state.titleInfo();
  return {
    name: p.nickname,
    status: p.status || '',
    titleId: ti.id,
    titleText: ti.text,
    avatarType: p.avatar ? p.avatar.type : '',
    avatarId: p.avatar && p.avatar.type === 'skull' ? p.avatar.id : '',
    avatarImg: p.avatarImg && p.avatarImg.length <= 40000 ? p.avatarImg : '',
  };
}

// Render a small avatar + name + title chip from a compact identity object (list / chat / room).
export function identityBadgeHTML(ident = {}, opts = {}) {
  const { cls = '', titleCls = 'sm' } = opts;
  const url = ident.avatarType === 'upload' && ident.avatarImg ? ident.avatarImg
    : ident.avatarType === 'skull' && SKULL_AVATARS.includes(ident.avatarId) ? skullUrl(ident.avatarId) : '';
  const titleId = ident.titleId && SHOP.title.items.some((i) => i.id === ident.titleId) ? ident.titleId : 'rookie';
  const titleText = ident.titleText || (SHOP.title.items.find((i) => i.id === titleId) || {}).name || '';
  const inner = url ? `<img class="av-img" src="${esc(url)}" alt="" draggable="false">` : `<span class="av-initial">${esc(String(ident.name || '?').slice(0, 1).toUpperCase())}</span>`;
  return `<span class="id-badge ${esc(cls)}"><span class="av-ring ring-${esc(titleId)} av-xs">${inner}</span><span class="id-name">${esc(ident.name || '')}</span>${titleText ? `<span class="title-chip title-${esc(titleId)} ${titleCls}">${esc(titleText)}</span>` : ''}</span>`;
}

export function avatarInnerHTML(ident = {}) {
  const url = ident.avatarType === 'upload' && ident.avatarImg ? ident.avatarImg
    : ident.avatarType === 'skull' && SKULL_AVATARS.includes(ident.avatarId) ? skullUrl(ident.avatarId) : '';
  if (url) return `<img class="av-img" src="${esc(url)}" alt="" draggable="false">`;
  return esc(String(ident.name || '?').slice(0, 1).toUpperCase());
}

export function statusLineHTML(profile) {
  const s = profile && profile.status ? String(profile.status) : '';
  return s ? `<span class="prof-status">${esc(s)}</span>` : '';
}
