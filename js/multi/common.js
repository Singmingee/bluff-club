// BLUFF CLUB — shared helpers for MULTI game views

import { state } from '../core/state.js?v=3.5.3';
import { icon } from '../core/icons.js?v=3.5.3';
import { esc, fmt } from '../core/util.js?v=3.5.3';
import { Net } from './net.js?v=3.5.3';

export function mpHeaderHTML(en, kr, code, extra = '') {
  return `<div class="gbar">
    <button class="btn btn-ghost btn-sm gbar-back" type="button" data-act="mp-leave">${icon('arrowLeft', 14)} <span>나가기</span></button>
    <div class="gbar-title"><span class="en">${esc(en)}</span><small>${esc(kr)} · 멀티</small></div>
    <span class="gbar-chips">${icon('coin', 13)} <b class="tabular">${fmt(state.chips)}</b></span>
    <span class="mp-roomchip en tabular" title="친구 방 코드">${esc(code || '')}</span>
    ${extra || ''}
    <button class="icon-btn gbar-help" type="button" data-act="mp-help" aria-label="게임 방법">${icon('help', 18)}</button>
  </div>`;
}

// Deduct the ante from this client's own chips once per game number (honor-system virtual chips).
export function ensureAnte(code, gameNo, ante) {
  if (!code || gameNo === undefined || gameNo === null) return false;
  const key = `bc.mp.ante.${code}.${gameNo}`;
  try {
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, '1');
  } catch (_) {}
  const amt = Math.min(Math.max(0, Math.round(Number(ante) || 0)), state.chips);
  if (amt > 0) state.take(amt);
  return true;
}

// Run a settlement exactly once per key (per game / per hand).
export function settleOnce(key, fn) {
  const k = `bc.mp.settle.${key}`;
  try {
    if (sessionStorage.getItem(k)) return false;
    sessionStorage.setItem(k, '1');
  } catch (_) {}
  try {
    fn();
  } catch (e) {
    console.error(e);
  }
  return true;
}

export function resetMpKeys(code) {
  try {
    const kill = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.indexOf(`.${code}.`) >= 0) kill.push(k);
    }
    kill.forEach((k) => sessionStorage.removeItem(k));
  } catch (_) {}
}

export async function leaveMp(ctx, gameKr) {
  const room = Net.getRoom();
  const finished = !!(room && room.state && room.state.finished);
  const playing = room && room.status === 'playing' && !finished;
  if (playing) {
    const ok = await ctx.confirm({
      title: '방 나가기',
      html: `진행 중인 멀티 게임에서 나가면 <b>기권</b> 처리되고 판돈을 돌려받지 못해요.<br>정말 나갈까요?`,
      confirmLabel: '나가기',
      cancelLabel: '계속하기',
      danger: true,
    });
    if (!ok) return false;
  }
  const code = Net.getCode();
  await Net.leaveRoom();
  if (code) resetMpKeys(code);
  try {
    history.replaceState(null, '', location.pathname + '#/lobby');
  } catch (_) {}
  ctx.go('#/lobby');
  return true;
}

// Host "back to lobby" for the whole room.
export async function hostBackToLobby() {
  await Net.hostPatch({ status: 'lobby', state: null, actions: {}, result: null });
}
