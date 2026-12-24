// BLUFF CLUB v2.2 — redeem / promo code modal (#28448)
// Players type a code (case-insensitive) and redeem chips / a cosmetic once per account.
// Codes live in Firebase /bluffClub/codes/{CODE}; per-user redemptions in /bluffClub/codeUses/{userId}/{CODE}.

import { icon } from '../core/icons.js?v=3.4.3';
import { esc, fmt } from '../core/util.js?v=3.4.3';
import { openModal, toast } from '../core/ui.js?v=3.4.3';
import { redeemCode, normalizeCode, socialMe } from '../core/social.js?v=3.4.3';
import { shopItem, SHOP } from '../core/shop.js?v=3.4.3';

function parseRewardItem(rewardItemId) {
  const raw = String(rewardItemId || '').trim();
  if (!raw) return null;
  const [cat, id] = raw.includes(':') ? raw.split(':') : ['title', raw];
  const item = shopItem(cat, id);
  if (!item) return null;
  return { cat, id, item };
}

export function applyCodeReward(state, ctx, res) {
  const msgs = [];
  const chips = Math.max(0, Math.round(Number(res.rewardChips) || 0));
  if (chips > 0) {
    state.grant(chips, 'bonus', `코드 ${res.code} 보상 +${fmt(chips)}`);
    msgs.push(`+${fmt(chips)} CHIPS`);
  }
  const ri = parseRewardItem(res.rewardItemId);
  if (ri) {
    const shop = state.profile.shop;
    if (shop && shop.owned && shop.owned[ri.cat]) {
      if (!shop.owned[ri.cat].includes(ri.id)) {
        shop.owned[ri.cat].push(ri.id);
        state.save();
        state.emit();
      }
      msgs.push(`${ri.item.name} 해금`);
    }
  }
  return msgs;
}

export function openCodeModal(ctx) {
  if (!ctx || !ctx.state) return null;
  const { state, audio, fx } = ctx;
  let busy = false;
  let resultHTML = '';

  const html = `
    <div class="code-modal" id="codeModal">
      <div class="code-hero">
        <span class="code-hero-ic">${icon('gift', 20)}</span>
        <div><b class="en">REDEEM CODE</b><small>운영자가 공개한 코드를 입력하면 칩 또는 코스메틱을 받을 수 있어요. (대소문자 구분 없음 · 계정당 코드 1회)</small></div>
      </div>
      <div class="code-row">
        <input class="field-input code-input en tabular" id="codeInput" maxlength="24" placeholder="예: BUCKSHOT22" autocomplete="off" spellcheck="false" aria-label="코드 입력">
        <button type="button" class="btn btn-gold" id="codeSubmit" data-act="code-redeem">${icon('check', 14)} 등록</button>
      </div>
      <div class="code-result" id="codeResult" aria-live="polite"></div>
      <p class="adm-hint">${icon('shield', 12)} 내 계정 <b class="tabular">${esc(socialMe().id || '')}</b>에 1회만 등록됩니다.</p>
    </div>`;

  const modal = openModal({
    title: `코드 입력 <span class="modal-kr">REDEEM CODE</span>`,
    sub: '프로모션 코드 · 보상 칩 · 코스메틱 해금',
    html,
    panelCls: 'modal-code',
    dismissible: true,
    actions: [{ label: '닫기', cls: 'btn-ghost' }],
  });
  if (!modal) return null;
  const back = modal.back;
  const q = (s) => back.querySelector(s);
  const inp = q('#codeInput');
  const resEl = q('#codeResult');
  const btn = q('#codeSubmit');

  async function submit() {
    if (busy) return;
    const raw = inp ? inp.value : '';
    const code = normalizeCode(raw);
    if (!code) {
      if (resEl) { resEl.className = 'code-result err'; resEl.textContent = '코드를 입력해 주세요.'; }
      try { audio.error(); } catch (_) {}
      return;
    }
    busy = true;
    if (btn) { btn.disabled = true; btn.textContent = '확인 중…'; }
    const res = await redeemCode(code);
    busy = false;
    if (btn) { btn.disabled = false; btn.innerHTML = `${icon('check', 14)} 등록`; }
    if (!res.ok) {
      if (resEl) { resEl.className = 'code-result err'; resEl.textContent = res.error || '등록에 실패했어요.'; }
      try { audio.error(); } catch (_) {}
      return;
    }
    const msgs = applyCodeReward(state, ctx, res);
    const label = msgs.length ? msgs.join(' · ') : '보상 없음 (코드가 등록되었습니다)';
    if (resEl) { resEl.className = 'code-result ok'; resEl.innerHTML = `${icon('check', 14)} <b>${esc(res.code)}</b> 등록 완료 — <b>${esc(label)}</b>${res.usesLeft >= 0 ? ` · 남은 수량 ${res.usesLeft}개` : ''}`; }
    try { audio.cashout(); } catch (_) {}
    try { fx.coinsFrom(fx.w / 2, fx.h / 2, '#chipPill', 12); } catch (_) {}
    toast(`코드 등록 완료 — ${label}`, 'gold', 2600);
  }

  if (btn) btn.addEventListener('click', submit);
  if (inp) {
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
    });
    setTimeout(() => { try { inp.focus(); } catch (_) {} }, 60);
  }
  return modal;
}
