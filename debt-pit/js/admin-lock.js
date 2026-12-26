// DEBT PIT v2.5.0 — hidden operator (ADMIN) code lock.
// Only the SHA-256 hex digest is stored here — the plaintext code never appears in the source or logs.
// Same digest as BUCKSHOT ROULETTE (js/core/admin-lock.js) so one operator code opens both games.
// Verification uses WebCrypto (crypto.subtle.digest); there is no insecure fallback — without WebCrypto unlock fails.

export const ADMIN_CODE_SHA256 = '76008510a93031ca62b97d3dc9d02c6165a0b2a1ed479680d24049833d1fb7b0';
export const ADMIN_UNLOCK_KEYS = ['bluffclub.adminUnlock.v1', 'debtpit.adminUnlock.v1'];
export const DEBT_ADMIN_UNLOCK_KEY = 'debtpit.adminUnlock.v1';

export async function sha256Hex(text) {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle || typeof crypto.subtle.digest !== 'function') return null;
    const data = new TextEncoder().encode(String(text == null ? '' : text));
    const buf = await crypto.subtle.digest('SHA-256', data);
    const bytes = new Uint8Array(buf);
    let out = '';
    for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
    return out;
  } catch (_) {
    return null;
  }
}

export async function verifyAdminCode(input) {
  const h = await sha256Hex(String(input == null ? '' : input).trim());
  if (!h || h.length !== ADMIN_CODE_SHA256.length) return false;
  let diff = 0;
  for (let i = 0; i < h.length; i++) diff |= h.charCodeAt(i) ^ ADMIN_CODE_SHA256.charCodeAt(i);
  return diff === 0;
}

// Unlocked for this tab if BUCKSHOT already unlocked it here, or DEBT PIT's own key is set.
export function isAdminUnlocked() {
  try {
    for (const k of ADMIN_UNLOCK_KEYS) if (sessionStorage.getItem(k) === '1') return true;
  } catch (_) {}
  return false;
}

export function setAdminUnlocked() {
  try { sessionStorage.setItem(DEBT_ADMIN_UNLOCK_KEY, '1'); return true; } catch (_) { return false; }
}

export function clearAdminUnlocked() {
  try { sessionStorage.removeItem(DEBT_ADMIN_UNLOCK_KEY); } catch (_) {}
}
