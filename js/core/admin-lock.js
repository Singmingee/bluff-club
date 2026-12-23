// BLUFF CLUB v3.2 — operator (ADMIN) code lock.
// Only the SHA-256 hex digest is stored here — the plaintext code never appears in the source.
// Verification uses WebCrypto (crypto.subtle.digest); no insecure fallback exists: without WebCrypto unlock fails.

export const ADMIN_CODE_SHA256 = '76008510a93031ca62b97d3dc9d02c6165a0b2a1ed479680d24049833d1fb7b0';
export const ADMIN_UNLOCK_KEY = 'bluffclub.adminUnlock.v1';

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
