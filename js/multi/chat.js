// BLUFF CLUB v2.4 — shared realtime ROOM CHAT widget (waiting room + active multiplayer game)
// Collapse/expand corner FAB with unread badge · slim dark glass panel · nickname + timestamp + HTML-escaped text
// · anti-spam cooldown · quick reaction chips (ㅋㅋ · 실탄이냐 · 살려줘 · GG).
// Data lives at bluffClub/rooms/{code}/chat (Firebase RTDB) with BroadcastChannel fallback via Net.sendChat.

import { esc } from '../core/util.js';
import { icon } from '../core/icons.js';
import { Net } from './net.js';

const CHIPS = ['ㅋㅋ', '실탄이냐', '살려줘', 'GG'];
const COOLDOWN_MS = 600;

function hhmm(ts) {
  try {
    const d = new Date(Number(ts) || Date.now());
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  } catch (_) {
    return '';
  }
}

function chatArr(room) {
  const c = room && room.chat;
  if (!c || typeof c !== 'object') return [];
  const arr = Array.isArray(c) ? c.slice() : Object.values(c);
  return arr.filter((m) => m && typeof m === 'object' && m.text).sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0));
}

export function createMpChat({ host, audio, variant = 'lobby', onOpenChange = null }) {
  const pid = Net.getPid();
  let open = false;
  let seenTs = 0; // newest message timestamp already read
  let seenN = 0;
  let lastSentAt = 0;
  let lastLogSig = '';
  let roomRef = null;
  let destroyed = false;

  const el = document.createElement('div');
  el.className = `mpchat mpchat-${variant}`;
  el.dataset.open = '0';
  el.innerHTML = `
    <button type="button" class="mpchat-fab" data-mpchat="toggle" aria-label="채팅 열기" aria-expanded="false" title="실시간 채팅">
      <span class="mpchat-fab-ic">${icon('chat', 18)}</span>
      <span class="mpchat-fab-txt">채팅</span>
      <span class="mpchat-badge" aria-hidden="true"></span>
    </button>
    <div class="mpchat-panel" role="dialog" aria-label="실시간 채팅">
      <div class="mpchat-head">
        <b class="en">ROOM CHAT</b><span class="mpchat-sub">실시간 · 방 채팅</span>
        <button type="button" class="mpchat-x" data-mpchat="close" aria-label="채팅 접기">✕</button>
      </div>
      <div class="mpchat-log" id="mpchatLog" aria-live="polite"></div>
      <div class="mpchat-chips">
        ${CHIPS.map((t) => `<button type="button" class="mpchat-chip" data-mpchat="quick" data-text="${esc(t)}">${esc(t)}</button>`).join('')}
      </div>
      <form class="mpchat-form" autocomplete="off">
        <input class="mpchat-input" maxlength="80" placeholder="메시지 입력…" aria-label="채팅 메시지" enterkeyhint="send">
        <button type="submit" class="mpchat-send">전송</button>
      </form>
    </div>`;
  if (host) host.appendChild(el);

  const q = (s) => el.querySelector(s);
  const logEl = q('.mpchat-log');
  const badgeEl = q('.mpchat-badge');
  const inputEl = q('.mpchat-input');

  function setOpen(next, focus = true) {
    if (open === next) return;
    open = next;
    el.dataset.open = open ? '1' : '0';
    const fab = q('.mpchat-fab');
    if (fab) fab.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      if (roomRef) {
        const msgs = chatArr(roomRef);
        seenN = msgs.length;
        seenTs = msgs.length ? Number(msgs[msgs.length - 1].ts) || 0 : 0;
      }
      renderBadge();
      if (focus && inputEl && window.innerWidth > 760) { try { inputEl.focus(); } catch (_) {} }
      if (logEl) logEl.scrollTop = logEl.scrollHeight;
    }
    if (typeof onOpenChange === 'function') { try { onOpenChange(open); } catch (_) {} }
  }

  function renderBadge() {
    if (!badgeEl) return;
    let unread = 0;
    if (!open && roomRef) {
      const msgs = chatArr(roomRef);
      const fresh = msgs.filter((m) => (Number(m.ts) || 0) > seenTs || msgs.length > seenN);
      unread = fresh.filter((m) => m.pid !== pid).length;
      if (!unread && msgs.length > seenN) unread = Math.max(0, msgs.length - seenN);
    }
    badgeEl.textContent = unread > 9 ? '9+' : String(unread || '');
    badgeEl.classList.toggle('show', unread > 0);
    el.classList.toggle('has-unread', unread > 0);
  }

  function renderLog(room) {
    if (!logEl) return;
    const msgs = chatArr(room);
    const sig = msgs.map((m) => `${m.id || ''}:${m.ts || ''}:${m.pid || ''}:${m.text || ''}`).join('|') + `|${open ? 1 : 0}`;
    if (sig === lastLogSig) return;
    lastLogSig = sig;
    const wasBottom = logEl.scrollHeight - logEl.scrollTop - logEl.clientHeight < 28;
    logEl.innerHTML = msgs.length
      ? msgs.slice(-40).map((m) => {
          const mine = m.pid === pid;
          return `<div class="mpchat-msg ${mine ? 'me' : ''}">
            <b class="mpchat-name">${esc(String(m.name || '?').slice(0, 12))}</b>
            <time class="mpchat-time tabular">${hhmm(m.ts)}</time>
            <span class="mpchat-txt">${esc(String(m.text || ''))}</span>
          </div>`;
        }).join('')
      : `<div class="mpchat-empty">${icon('chat', 14)} 아직 메시지가 없어요 — 먼저 인사해 보세요!</div>`;
    if (open || wasBottom) logEl.scrollTop = logEl.scrollHeight;
  }

  function update(room) {
    if (destroyed) return;
    roomRef = room || null;
    const msgs = chatArr(room);
    if (open) {
      seenN = msgs.length;
      seenTs = msgs.length ? Number(msgs[msgs.length - 1].ts) || 0 : 0;
    }
    renderLog(room);
    renderBadge();
  }

  function send(raw) {
    const text = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!text) return;
    const now = Date.now();
    if (now - lastSentAt < COOLDOWN_MS) return; // anti-spam cooldown
    lastSentAt = now;
    try { audio && audio.click && audio.click(); } catch (_) {}
    Promise.resolve(Net.sendChat(text)).then((msg) => {
      if (msg && roomRef) {
        roomRef.chat = roomRef.chat || {};
        roomRef.chat[msg.id] = msg;
        update(roomRef);
      }
    }).catch(() => {});
  }

  function onClick(e) {
    const b = e.target.closest && e.target.closest('[data-mpchat]');
    if (!b) return;
    e.stopPropagation();
    const act = b.getAttribute('data-mpchat');
    if (act === 'toggle') {
      try { audio && audio.click && audio.click(); } catch (_) {}
      setOpen(!open);
    } else if (act === 'close') {
      try { audio && audio.click && audio.click(); } catch (_) {}
      setOpen(false);
    } else if (act === 'quick') {
      send(b.getAttribute('data-text'));
    }
  }
  function onSubmit(e) {
    e.preventDefault();
    if (!inputEl) return;
    const v = inputEl.value;
    inputEl.value = '';
    send(v);
  }
  el.addEventListener('click', onClick);
  const form = q('.mpchat-form');
  if (form) form.addEventListener('submit', onSubmit);

  renderBadge();

  return {
    el,
    update,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!open),
    isOpen: () => open,
    send,
    destroy() {
      destroyed = true;
      el.removeEventListener('click', onClick);
      if (form) form.removeEventListener('submit', onSubmit);
      try { el.remove(); } catch (_) {}
    },
  };
}
