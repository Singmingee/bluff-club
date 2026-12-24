// BLUFF CLUB v2.5 — shared profile decoration helpers (#31098)
// Avatar (uploaded 128×128 or one of 10 CC0 skull emblems) + title chip + status line,
// rendered consistently across topbar, lobby ranking, presence list, multiplayer rooms, chat.

import { esc } from './util.js?v=3.4.3';
import { SHOP, titleTextOf } from './shop.js?v=3.4.3';

export const SKULL_AVATARS = Array.from({ length: 10 }, (_, i) => `skull_${String(i + 1).padStart(2, '0')}`);

// v3.4 — 13 new 3D rendered square avatars (futuristic helmet · mech droid · venetian mask · kitsune ×10)
export const AVATARS_3D = [
  { id: 'av_futuristic_helmet', name: '퓨처리스틱 헬멧', en: 'FUTURISTIC HELMET' },
  { id: 'av_mech_droid', name: '배틀 드로이드', en: 'BATTLE DROID' },
  { id: 'av_venetian_mask', name: '베네치안 마스크', en: 'VENETIAN MASK' },
  { id: 'av_kitsune_01', name: '키츠네 01 · 금', en: 'KITSUNE 01' },
  { id: 'av_kitsune_02', name: '키츠네 02 · 은', en: 'KITSUNE 02' },
  { id: 'av_kitsune_03', name: '키츠네 03 · 청', en: 'KITSUNE 03' },
  { id: 'av_kitsune_04', name: '키츠네 04 · 적', en: 'KITSUNE 04' },
  { id: 'av_kitsune_05', name: '키츠네 05 · 백', en: 'KITSUNE 05' },
  { id: 'av_kitsune_06', name: '키츠네 06 · 흑', en: 'KITSUNE 06' },
  { id: 'av_kitsune_07', name: '키츠네 07 · 호박', en: 'KITSUNE 07' },
  { id: 'av_kitsune_08', name: '키츠네 08 · 자청', en: 'KITSUNE 08' },
  { id: 'av_kitsune_09', name: '키츠네 09 · 진홍', en: 'KITSUNE 09' },
  { id: 'av_kitsune_10', name: '키츠네 10 · 설화', en: 'KITSUNE 10' },
];
export const AVATAR_3D_IDS = AVATARS_3D.map((a) => a.id);

export function skullUrl(id) {
  return `assets/avatars/${id}.webp`;
}
export function avatar3dUrl(id) {
  return `assets/avatars/${id}.webp?v=3.4.3`;
}

// Resolve the avatar image URL (or '' when the default initial avatar is shown).
export function avatarUrlOf(profile) {
  if (!profile) return '';
  const av = profile.avatar;
  if (av && av.type === 'upload' && profile.avatarImg) return profile.avatarImg;
  if (av && av.type === 'skull' && SKULL_AVATARS.includes(av.id)) return skullUrl(av.id);
  if (av && av.type === '3d' && AVATAR_3D_IDS.includes(av.id)) return avatar3dUrl(av.id);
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
    avatarId: p.avatar && (p.avatar.type === 'skull' || p.avatar.type === '3d') ? p.avatar.id : '',
    avatarImg: p.avatarImg && p.avatarImg.length <= 40000 ? p.avatarImg : '',
  };
}

// Render a small avatar + name + title chip from a compact identity object (list / chat / room).
export function identityBadgeHTML(ident = {}, opts = {}) {
  const { cls = '', titleCls = 'sm' } = opts;
  const url = ident.avatarType === 'upload' && ident.avatarImg ? ident.avatarImg
    : ident.avatarType === 'skull' && SKULL_AVATARS.includes(ident.avatarId) ? skullUrl(ident.avatarId)
    : ident.avatarType === '3d' && AVATAR_3D_IDS.includes(ident.avatarId) ? avatar3dUrl(ident.avatarId) : '';
  const titleId = ident.titleId && SHOP.title.items.some((i) => i.id === ident.titleId) ? ident.titleId : 'rookie';
  const titleText = ident.titleText || (SHOP.title.items.find((i) => i.id === titleId) || {}).name || '';
  const inner = url ? `<img class="av-img" src="${esc(url)}" alt="" draggable="false">` : `<span class="av-initial">${esc(String(ident.name || '?').slice(0, 1).toUpperCase())}</span>`;
  return `<span class="id-badge ${esc(cls)}"><span class="av-ring ring-${esc(titleId)} av-xs">${inner}</span><span class="id-name">${esc(ident.name || '')}</span>${titleText ? `<span class="title-chip title-${esc(titleId)} ${titleCls}">${esc(titleText)}</span>` : ''}</span>`;
}

export function avatarInnerHTML(ident = {}) {
  const url = ident.avatarType === 'upload' && ident.avatarImg ? ident.avatarImg
    : ident.avatarType === 'skull' && SKULL_AVATARS.includes(ident.avatarId) ? skullUrl(ident.avatarId)
    : ident.avatarType === '3d' && AVATAR_3D_IDS.includes(ident.avatarId) ? avatar3dUrl(ident.avatarId) : '';
  if (url) return `<img class="av-img" src="${esc(url)}" alt="" draggable="false">`;
  return esc(String(ident.name || '?').slice(0, 1).toUpperCase());
}

export function statusLineHTML(profile) {
  const s = profile && profile.status ? String(profile.status) : '';
  return s ? `<span class="prof-status">${esc(s)}</span>` : '';
}
