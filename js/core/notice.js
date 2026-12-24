// BLUFF CLUB — lounge one-line notice banner (Firebase /bluffClub/notice + local fallback).
// Only the Singmingee admin console writes here; every client reads & renders it.
// v2.2: notice object also carries a `maintenance` flag → the top banner switches to a red 점검 mode
// and is shown on every screen while maintenance is ON.

import { fbBase } from '../multi/net.js?v=3.5.1';

const LOCAL_KEY = 'bluffclub.notice.v1';
let cache = undefined; // undefined = not loaded, null = no notice
let loadPromise = null;
const listeners = new Set();

function readLocal() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    const text = v && typeof v === 'object' ? String(v.text || '') : String(v || '');
    const maintenance = !!(v && typeof v === 'object' && v.maintenance);
    return text.trim() || maintenance
      ? { text: text.trim().slice(0, 80), ts: Number(v.ts) || 0, maintenance, source: 'local' }
      : null;
  } catch (_) {
    return null;
  }
}

function writeLocal(val) {
  try {
    if (val) localStorage.setItem(LOCAL_KEY, JSON.stringify({ text: val.text || '', ts: val.ts, maintenance: !!val.maintenance }));
    else localStorage.removeItem(LOCAL_KEY);
  } catch (_) {}
}

function notify() {
  for (const fn of Array.from(listeners)) {
    try { fn(cache); } catch (_) {}
  }
}

export function cachedNotice() {
  return cache === undefined ? null : cache;
}

export function subscribeNotice(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

async function fetchWithTimeout(url, opts = {}, ms = 4000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, Object.assign({ cache: 'no-store', signal: ctrl.signal }, opts));
  } finally {
    clearTimeout(timer);
  }
}

export async function loadNotice(force = false) {
  if (!force && cache !== undefined) return cache;
  if (!force && loadPromise) return loadPromise;
  loadPromise = (async () => {
    let cloud = null;
    let cloudOk = false;
    try {
      const res = await fetchWithTimeout(`${fbBase()}/notice.json`);
      if (res.ok) {
        const data = await res.json();
        cloudOk = true;
        const text = data && typeof data === 'object' ? String(data.text || '') : String(data || '');
        const maintenance = !!(data && typeof data === 'object' && data.maintenance);
        if (text.trim() || maintenance) cloud = { text: text.trim().slice(0, 80), ts: Number(data && data.ts) || 0, maintenance, source: 'cloud' };
      }
    } catch (_) {}
    if (cloud) cache = cloud;
    else {
      // Remote cleared or unreachable → local fallback (admin may have saved offline).
      cache = readLocal();
    }
    if (!cloudOk && cache) cache = Object.assign({}, cache, { source: cache.source || 'local' });
    notify();
    return cache;
  })();
  try {
    return await loadPromise;
  } finally {
    loadPromise = null;
  }
}

export async function saveNotice(textRaw, opts = {}) {
  const text = String(textRaw || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const maintenance = !!opts.maintenance;
  if (!text && !maintenance) return { ok: false, error: '공지 내용을 입력해 주세요.' };
  const ts = Date.now();
  let cloud = false;
  try {
    const res = await fetchWithTimeout(
      `${fbBase()}/notice.json`,
      { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, ts, maintenance }) },
      4500
    );
    cloud = res.ok;
  } catch (_) {
    cloud = false;
  }
  cache = { text, ts, maintenance, source: cloud ? 'cloud' : 'local' };
  writeLocal(cache);
  notify();
  return { ok: true, cloud, notice: cache };
}

export async function clearNotice() {
  let cloud = false;
  try {
    const res = await fetchWithTimeout(`${fbBase()}/notice.json`, { method: 'DELETE' }, 4500);
    cloud = res.ok;
  } catch (_) {
    cloud = false;
  }
  cache = null;
  writeLocal(null);
  notify();
  return { ok: true, cloud };
}
